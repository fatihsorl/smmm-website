import { NextResponse } from "next/server";
import { db, withUser } from "@/lib/masraf/server";

export async function GET(request: Request) {
  return withUser(request, async (user) => {
    const sql = db();
    const [clients, entries] = await sql.transaction([
      sql`select id, name, phone, case_no as "caseNo" from clients where user_id = ${user.id}`,
      sql`select id, client_id as "clientId", type, to_char(date, 'YYYY-MM-DD') as date,
            amount::float8 as amount, category, seller, receipt_no as "receiptNo", note,
            receipt_name as "receiptName", receipt_type as "receiptType"
          from entries where user_id = ${user.id} order by date desc, created_at desc`,
    ]);
    return NextResponse.json(
      { name: user.name, clients, entries },
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
