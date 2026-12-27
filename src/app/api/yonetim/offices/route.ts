import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { cleanText, fail, hashPassword, isUuid } from "@/lib/masraf/server";
import { isEmail } from "@/lib/office/cari";
import { FIRST_OFFICE } from "@/lib/office/schema";
import { newPassword, officeDb, query, withAdmin } from "@/lib/office/server";
import type { OfficeRow } from "@/lib/office/types";

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;

function readOffice(body: Record<string, unknown> | null) {
  const office = {
    name: cleanText(body?.name, 80).replace(/[\r\n]+/g, " "),
    email: cleanText(body?.email, 120),
    receiptLimit: body?.receiptLimit as number,
  };
  if (!office.name || !isEmail(office.email)) {
    return "Ofis adını ve geçerli bir e-posta yazın.";
  }
  if (!Number.isInteger(office.receiptLimit) || office.receiptLimit < 0 || office.receiptLimit > 100_000) {
    return "Aylık fiş sınırını sayı olarak yazın.";
  }
  return office;
}

/** Yalnızca hesap bilgileri ve sayılar; diğer ofislerin mükellefleri buradan görünmez. */
export async function GET(request: Request) {
  return withAdmin(request, async () => {
    const rows = await query`
      select o.id, o.name, o.email, o.active, o.software, o.receipt_limit, u.username, o.created_at::date::text as since,
        (select count(*)::int from office_clients c where c.office_id = o.id) as clients,
        coalesce((select files from office_usage g where g.office_id = o.id
          and g.month = to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM')), 0) as files
      from offices o join office_users u on u.office_id = o.id
      where o.id <> ${FIRST_OFFICE}
      order by o.created_at desc`;
    const offices = rows.map((row): OfficeRow => ({
      id: row.id, name: row.name, email: row.email, active: row.active, software: row.software, receiptLimit: row.receipt_limit ?? 0,
      username: row.username, since: row.since, clients: row.clients, files: row.files,
    }));
    return NextResponse.json(offices, { headers: { "Cache-Control": "no-store" } });
  });
}

/** Yeni ofis açar. Şifre yalnızca bu yanıtta görünür. */
export async function POST(request: Request) {
  return withAdmin(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const office = readOffice(body);
    if (typeof office === "string") {
      return fail(office, 400);
    }
    const username = cleanText(body?.username, 30).toLowerCase();
    if (!USERNAME.test(username)) {
      return fail("Kullanıcı adı 3 ila 30 karakter olsun; küçük harf (Türkçe harf olmadan), rakam, nokta ve tire kullanın.", 400);
    }
    const sql = await officeDb();
    const [taken] = await sql`select 1 from office_users where username = ${username}`;
    if (taken) {
      return fail("Bu kullanıcı adı alınmış, başka bir ad yazın.", 409);
    }
    const id = randomUUID();
    const password = newPassword();
    await sql.transaction([
      sql`insert into offices (id, name, email, receipt_limit) values (${id}, ${office.name}, ${office.email}, ${office.receiptLimit})`,
      sql`insert into office_users (id, office_id, username, password_hash)
          values (${randomUUID()}, ${id}, ${username}, ${await hashPassword(password)})`,
    ]);
    return NextResponse.json({ username, password }, { headers: { "Cache-Control": "no-store" } });
  });
}

/** Bilgileri ve açık/kapalı durumunu kaydeder. Kapatılan ofisin verisi silinmez, girişi kapanır. */
export async function PUT(request: Request) {
  return withAdmin(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const office = readOffice(body);
    if (typeof office === "string") {
      return fail(office, 400);
    }
    if (!isUuid(body?.id) || body.id === FIRST_OFFICE || typeof body.active !== "boolean" || typeof body.software !== "boolean") {
      return fail("Bilgiler eksik.", 400);
    }
    const saved = await query`
      update offices set name = ${office.name}, email = ${office.email}, receipt_limit = ${office.receiptLimit}, active = ${body.active},
        software = ${body.software === true}
      where id = ${body.id} returning 1`;
    return saved.length ? NextResponse.json({ ok: true }) : fail("Ofis bulunamadı.", 404);
  });
}

/** Ofisi bütün verisiyle siler. Yanlış ofis silinmesin diye adı da gönderilir; ilk ofis silinemez. */
export async function DELETE(request: Request) {
  return withAdmin(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!isUuid(body?.id) || body.id === FIRST_OFFICE) {
      return fail("Ofis bulunamadı.", 400);
    }
    const name = cleanText(body.name, 80);
    const sql = await officeDb();
    const [, removed] = await sql.transaction([
      // Makbuzların ofise bağı yoktur, kendiliğinden silinmez.
      sql`delete from office_receipts where exists (select 1 from offices where id = ${body.id} and name = ${name}) and owner_id in (
        select id from office_clients where office_id = ${body.id} union all select id from office_people where office_id = ${body.id})`,
      sql`delete from offices where id = ${body.id} and name = ${name} returning 1`,
    ]);
    return removed.length ? NextResponse.json({ ok: true }) : fail("Ofis adı uymuyor, silinmedi.", 409);
  });
}
