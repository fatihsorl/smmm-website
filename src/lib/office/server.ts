import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { isAllowedOrigin } from "@/lib/request-origin";
import { cleanText, db, fail, isUuid } from "@/lib/masraf/server";
import { CLIENT_TYPES, isMonth, type Duties } from "@/lib/office/rules";
import { BOOK_LABELS, INVOICE_LABELS, type BookType, EMPTY_SECRETS, readInvoiceType, type OfficeClient, type Secrets, type VaultSection } from "@/lib/office/types";

const COOKIE = "soral_office_session";
/** Şifre içeren bölüm olduğu için oturum bir gün sürer. */
const SESSION_SEC = 86_400;
const MAX_ATTEMPTS = 8;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Bu adresten deneme hakkı kaldıysa true. Sayaç veritabanında durur, sunucu değişse de sıfırlanmaz. */
export async function takeAttempt(ip: string) {
  const [row] = await db()`
    insert into office_attempts (ip_hash, count, reset_at)
    values (${sha256(ip)}, 1, now() + interval '15 minutes')
    on conflict (ip_hash) do update set
      count = case when office_attempts.reset_at < now() then 1 else office_attempts.count + 1 end,
      reset_at = case when office_attempts.reset_at < now()
        then now() + interval '15 minutes' else office_attempts.reset_at end
    returning count`;
  return row.count <= MAX_ATTEMPTS;
}

export const clearAttempts = (ip: string) =>
  db()`delete from office_attempts where ip_hash = ${sha256(ip)} or reset_at < now()`;

export async function ownerHash(): Promise<string | null> {
  const [row] = await db()`select password_hash from office_owner`;
  return row?.password_hash ?? null;
}

export async function startOwnerSession(response: NextResponse) {
  const token = randomBytes(32).toString("base64url");
  const sql = db();
  await sql.transaction([
    sql`delete from office_sessions where expires_at < now()`,
    sql`insert into office_sessions (token_hash, expires_at)
        values (${sha256(token)}, now() + make_interval(secs => ${SESSION_SEC}))`,
  ]);
  setCookie(response, token, SESSION_SEC);
}

function setCookie(response: NextResponse, value: string, maxAge: number) {
  response.cookies.set(COOKIE, value, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function isOwnerRequest() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) {
    return false;
  }
  const rows = await db()`
    select 1 from office_sessions where token_hash = ${sha256(token)} and expires_at > now()`;
  return rows.length > 0;
}

export async function endOwnerSession(response: NextResponse) {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) {
    setCookie(response, "", 0);
    await db()`delete from office_sessions where token_hash = ${sha256(token)}`;
  }
}

/** Yalnızca /yonetim oturumunda çalışır; /masraf oturumu yetmez. */
export async function withOwner(request: Request, handler: () => Promise<Response>) {
  if (!isAllowedOrigin(request)) {
    return fail("Geçersiz istek.", 403);
  }
  try {
    return (await isOwnerRequest()) ? await handler() : fail("Oturum gerekli.", 401);
  } catch (error) {
    // Hata nesnesi sorgu değerlerini taşıyabilir; yalnızca iletisi yazılır.
    console.error("Office API error:", error instanceof Error ? error.message : "bilinmeyen");
    return fail("İşlem yapılamadı, biraz sonra tekrar deneyin.", 500);
  }
}

function secretKey() {
  const key = Buffer.from(process.env.OFFICE_SECRET_KEY ?? "", "base64");
  if (key.length !== 32) {
    throw new Error("OFFICE_SECRET_KEY tanımlı değil.");
  }
  return key;
}

/** Mükellef kimliği şifreye bağlanır; bir satırın şifresi başka satıra taşınırsa açılmaz. */
export const sealSecrets = (clientId: string, secrets: Secrets) => seal(clientId, secrets);

function seal(owner: string, value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function openSecrets(clientId: string, sealed: string | null): Secrets {
  return sealed ? readSecrets(open(clientId, sealed)) : EMPTY_SECRETS;
}

function open(owner: string, sealed: string) {
  const raw = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", secretKey(), raw.subarray(0, 12))
    .setAAD(Buffer.from(owner))
    .setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
}

/** Şifre defteri tek parça şifrelenir; başlıklar da veritabanında açık durmaz. */
const VAULT = "sifre-defteri";
export async function readVault(): Promise<VaultSection[]> {
  const [row] = await db()`select sealed from office_vault`;
  return row ? (open(VAULT, row.sealed) as VaultSection[]) : [];
}
export const writeVault = (sections: VaultSection[]) => db()`
  insert into office_vault (id, sealed) values (1, ${seal(VAULT, sections)})
  on conflict (id) do update set sealed = excluded.sealed`;

export function readSecrets(body: Record<string, unknown> | null): Secrets {
  const result = { ...EMPTY_SECRETS };
  for (const key of Object.keys(result) as Array<keyof Secrets>) {
    result[key] = cleanText(body?.[key], 100);
  }
  return result;
}

function readDuties(value: unknown): Duties | null {
  const item = value as Record<string, unknown> | null;
  if (!item || !isMonth(item.from) || !["aylik", "uc", "yok"].includes(String(item.muhtasar))) {
    return null;
  }
  return {
    from: item.from,
    kdv: item.kdv === true,
    kdv2: item.kdv2 === true,
    muhtasar: item.muhtasar as Duties["muhtasar"],
    sgk: item.sgk === true,
    gecici: item.gecici === true,
    defter: item.defter === true,
  };
}

/** İstekten gelen mükellefi denetler; eksik ya da hatalıysa hata metni döner. */
export const isFee = (value: unknown): value is number | null =>
  value === null || (Number.isSafeInteger(value) && Number(value) > 0 && Number(value) < 1e12);

export function readClient(body: Record<string, unknown> | null): OfficeClient | string {
  const type = CLIENT_TYPES.find((item) => item === body?.type);
  if (!body || !isUuid(body.id) || !type) {
    return "Bilgiler eksik.";
  }
  const name = cleanText(body.name, 80);
  if (!name) {
    return "Mükellefin adını yazın.";
  }
  const duties = Array.isArray(body.duties) ? body.duties.slice(0, 60).map(readDuties) : [];
  if (!duties.length || duties.some((item) => !item)) {
    return "Beyanname bilgileri eksik.";
  }
  const { fee, ledgerFee = null } = body;
  if (!isFee(fee) || !isFee(ledgerFee)) {
    return "Ücret geçersiz.";
  }
  const { bookType = "" } = body;
  const invoiceType = readInvoiceType(body.invoiceType);
  if ((bookType !== "" && !Object.hasOwn(BOOK_LABELS, String(bookType))) || (invoiceType !== "" && !Object.hasOwn(INVOICE_LABELS, String(invoiceType)))) {
    return "Defter türü ya da fatura seçimi geçersiz.";
  }
  if (body.endMonth !== null && !isMonth(body.endMonth)) {
    return "Bitiş ayı geçersiz.";
  }
  return {
    id: body.id,
    type,
    name,
    fullName: cleanText(body.fullName),
    bookType: bookType as BookType,
    invoiceType,
    taxNo: cleanText(body.taxNo, 20),
    tckn: cleanText(body.tckn, 20),
    tradeNo: cleanText(body.tradeNo, 40),
    mersis: cleanText(body.mersis, 40),
    capital: cleanText(body.capital, 40),
    address: cleanText(body.address, 500),
    phone: cleanText(body.phone, 40),
    email: cleanText(body.email, 120),
    fee,
    ledgerFee,
    note: cleanText(body.note, 2000),
    endMonth: body.endMonth as string | null,
    duties: (duties as Duties[]).sort((a, b) => a.from.localeCompare(b.from)),
  };
}
