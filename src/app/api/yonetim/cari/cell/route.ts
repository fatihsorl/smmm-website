import { NextResponse } from "next/server";
import { fail, isUuid } from "@/lib/masraf/server";
import { isMonth } from "@/lib/office/rules";
import { officeDb, withOwner } from "@/lib/office/server";
import { isoDay } from "@/lib/tax-calendar";

/** Cari tablodaki tek hücreyi yazar: açılış bakiyesi, bir ay ya da bir yılın e-Defter ücreti. Boş tutar kaydı siler. */
export async function PUT(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientId, key, amount } = body ?? {};
    const current = isoDay(new Date()).slice(0, 7);
    const month = isMonth(key) && key <= current;
    const year = typeof key === "string" && /^20\d\d$/.test(key) && key <= current.slice(0, 4);
    if (!isUuid(clientId) || !(month || year || key === "acilis")) {
      return fail("Bu hücreye yazılamıyor.", 400);
    }
    // Ayda 0, "bu ay ücret yok" demektir.
    if (amount !== null && !(Number.isSafeInteger(amount) && Number(amount) >= (month ? 0 : 1) && Number(amount) < 1e12)) {
      return fail("Tutar geçersiz.", 400);
    }
    const sql = await officeDb();
    const patch = JSON.stringify({ [key as string]: amount });
    const saved = key === "acilis"
      ? await sql`update office_accounts set opening = ${amount ?? 0} where client_id = ${clientId} and client_id in (select id from office_clients where office_id = ${office.id}) returning 1`
      : month
        ? await sql`update office_accounts set past = jsonb_strip_nulls(past || ${patch}::jsonb) where client_id = ${clientId} and client_id in (select id from office_clients where office_id = ${office.id}) returning 1`
        : await sql`update office_accounts set ledgers = jsonb_strip_nulls(ledgers || ${patch}::jsonb) where client_id = ${clientId} and client_id in (select id from office_clients where office_id = ${office.id}) returning 1`;
    if (saved.length && key === current.slice(0, 4)) {
      // Bu yılın hücresi ile ücret penceresi ve mükellef kartı aynı tutarı gösterir.
      await sql`update office_clients set data = jsonb_set(data, '{ledgerFee}', ${JSON.stringify(amount)}::jsonb) where id = ${clientId} and office_id = ${office.id}`;
    }
    return saved.length ? NextResponse.json({ ok: true }) : fail("Önce bu mükellefin takibini başlatın.", 404);
  });
}
