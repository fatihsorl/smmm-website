import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isAllowedOrigin } from "@/lib/request-origin";

const COOKIE = "soral_masraf_session";
const SESSION_DAYS = 30;

export function db() {
  const url = process.env.MASRAF_DATABASE_URL;
  if (!url) {
    throw new Error("MASRAF_DATABASE_URL tanımlı değil.");
  }
  return neon(url);
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, (error, key) => (error ? reject(error) : resolve(key))),
  );
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

export async function passwordMatches(password: string, stored: string) {
  const [salt, hash] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(await derive(password, salt), hash);
}

export type MasrafUser = { id: string; name: string };

export async function currentUser(): Promise<MasrafUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) {
    return null;
  }
  const rows = await db()`
    select u.id, u.name from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${sha256(token)} and s.expires_at > now()`;
  return (rows[0] as MasrafUser | undefined) ?? null;
}

function setCookie(response: NextResponse, value: string, maxAge: number) {
  response.cookies.set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function startSession(userId: string, response: NextResponse) {
  const token = randomBytes(32).toString("base64url");
  const sql = db();
  await sql.transaction([
    sql`delete from sessions where expires_at < now()`,
    sql`insert into sessions (token_hash, user_id, expires_at)
        values (${sha256(token)}, ${userId}, now() + make_interval(days => ${SESSION_DAYS}))`,
  ]);
  setCookie(response, token, SESSION_DAYS * 86_400);
}

export async function endSession(response: NextResponse) {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) {
    await db()`delete from sessions where token_hash = ${sha256(token)}`;
  }
  setCookie(response, "", 0);
}

export const fail = (message: string, status: number) =>
  NextResponse.json({ message }, { status });

/** Köken ve oturum denetimini yapar; beklenmeyen hataları tek yerde yanıta çevirir. */
export async function withUser(
  request: Request,
  handler: (user: MasrafUser) => Promise<Response>,
) {
  if (!isAllowedOrigin(request)) {
    return fail("Geçersiz istek.", 403);
  }
  try {
    const user = await currentUser();
    return user ? await handler(user) : fail("Oturum gerekli.", 401);
  } catch (error) {
    console.error("Masraf API error:", error);
    return fail("İşlem yapılamadı, biraz sonra tekrar deneyin.", 500);
  }
}

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export const cleanText = (value: unknown, max = 300) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const RECEIPT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
};

/** Yalnızca bilinen görsel ve PDF türlerine izin verir; türü dosya adından belirler. */
export function receiptType(file: File) {
  return RECEIPT_TYPES[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}
