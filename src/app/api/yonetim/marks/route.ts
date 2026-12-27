import { NextResponse } from "next/server";
import { fail, isUuid } from "@/lib/masraf/server";
import { isMonth, KINDS, type Kind } from "@/lib/office/rules";
import { officeDb, withOwner } from "@/lib/office/server";

export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientId, month, kind, status } = body ?? {};
    if (
      !isUuid(clientId) ||
      !isMonth(month) ||
      !KINDS.includes(kind as Kind) ||
      !(status === null || ["onay", "yok", "acik"].includes(String(status)))
    ) {
      return fail("Bilgiler eksik.", 400);
    }
    const sql = await officeDb();
    if (status === null) {
      await sql`delete from office_marks where client_id = ${clientId} and month = ${month} and kind = ${kind as string}
        and exists (select 1 from office_clients where id = ${clientId} and office_id = ${office.id})`;
      return NextResponse.json({ at: null });
    }
    const [row] = await sql`
      insert into office_marks (client_id, month, kind, status)
      select id, ${month}, ${kind as string}, ${status as string} from office_clients where id = ${clientId} and office_id = ${office.id}
      on conflict (client_id, month, kind) do update set status = excluded.status, at = now()
      returning at`;
    return row ? NextResponse.json({ at: row.at }) : fail("Mükellef bulunamadı.", 404);
  });
}
