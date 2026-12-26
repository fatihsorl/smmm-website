import { NextResponse } from "next/server";
import { db, fail, isUuid } from "@/lib/masraf/server";
import { isMonth } from "@/lib/office/rules";
import { withOwner } from "@/lib/office/server";

/** Bir ayın makbuz tutarını yazar; tutar boşsa o ay "kesilmedi" olur. */
export async function POST(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { ownerId, month, amount } = body ?? {};
    const valid = amount === null || (Number.isSafeInteger(amount) && Number(amount) > 0 && Number(amount) < 1e12);
    if (!isUuid(ownerId) || !isMonth(month) || !valid) {
      return fail("Tutar geçersiz.", 400);
    }
    const sql = db();
    if (amount === null) {
      await sql`delete from office_receipts where owner_id = ${ownerId} and month = ${month}`;
      return NextResponse.json({ ok: true });
    }
    const rows = await sql`
      insert into office_receipts (owner_id, month, amount)
      select ${ownerId}::uuid, ${month}, ${amount}::bigint
      where exists (select 1 from office_clients where id = ${ownerId} union all select 1 from office_people where id = ${ownerId})
      on conflict (owner_id, month) do update set amount = excluded.amount
      returning 1`;
    return rows.length ? NextResponse.json({ ok: true }) : fail("Kişi bulunamadı.", 404);
  });
}
