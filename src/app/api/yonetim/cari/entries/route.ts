import { NextResponse } from "next/server";
import { cleanText, fail, isUuid } from "@/lib/masraf/server";
import { officeDb, query, withOwner } from "@/lib/office/server";
import { isoDay } from "@/lib/tax-calendar";

const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^20\d\d-\d\d-\d\d$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

/** Ödeme ya da ek borç yazar; aynı istek iki kez gelirse kayıt tekrarlanmaz. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { id, clientId, kind, date, amount, target = "" } = body ?? {};
    if (!isUuid(id) || !isUuid(clientId) || !["odeme", "borc"].includes(String(kind))) {
      return fail("Bilgiler eksik.", 400);
    }
    if (!Number.isSafeInteger(amount) || Number(amount) <= 0 || Number(amount) >= 1e12) {
      return fail("Tutar geçersiz.", 400);
    }
    if (!isDay(date) || date > isoDay(new Date())) {
      return fail("Tarih bugünden ileri olamaz.", 400);
    }
    if (typeof target !== "string" || !(target === "" || (kind === "odeme" && /^20\d\d$/.test(target)))) {
      return fail("Ödemenin ne için olduğu anlaşılamadı.", 400);
    }
    const sql = await officeDb();
    const [account] = await sql`select 1 from office_accounts where client_id = ${clientId} and client_id in (select id from office_clients where office_id = ${office.id})`;
    if (!account) {
      return fail("Önce bu mükellefin takibini başlatın.", 404);
    }
    await sql`
      insert into office_entries (id, client_id, kind, date, amount, note, target)
      values (${id}, ${clientId}, ${kind as string}, ${date}, ${amount as number}, ${cleanText(body?.note, 200)}, ${target})
      on conflict (id) do nothing`;
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(request: Request) {
  return withOwner(request, async (office) => {
    const id = new URL(request.url).searchParams.get("id");
    if (!isUuid(id)) {
      return fail("Kayıt bulunamadı.", 400);
    }
    await query`delete from office_entries where id = ${id}
      and client_id in (select id from office_clients where office_id = ${office.id})`;
    return NextResponse.json({ ok: true });
  });
}
