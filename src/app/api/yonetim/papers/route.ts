import { NextResponse } from "next/server";
import { fail, isUuid } from "@/lib/masraf/server";
import { isMonth } from "@/lib/office/rules";
import { query, withOwner } from "@/lib/office/server";
import { paperKey, STEPS, type Papers, type Step } from "@/lib/office/tasks";

export async function GET(request: Request) {
  return withOwner(request, async (office) => {
    const rows = await query`select p.client_id, p.month, p.step, p.at from office_papers p join office_clients c on c.id = p.client_id
      where c.office_id = ${office.id}`;
    const papers: Papers = Object.fromEntries(rows.map((row) => [paperKey(row.client_id, row.month, row.step), row.at]));
    return NextResponse.json(papers, { headers: { "Cache-Control": "no-store" } });
  });
}

export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientId, month, step, done } = body ?? {};
    if (!isUuid(clientId) || !isMonth(month) || !STEPS.includes(step as Step) || typeof done !== "boolean") {
      return fail("Bilgiler eksik.", 400);
    }
    const [client] = await query`select 1 from office_clients where id = ${clientId} and office_id = ${office.id}`;
    if (!client) {
      return fail("Mükellef bulunamadı.", 404);
    }
    if (done) {
      await query`insert into office_papers (client_id, month, step) values (${clientId}, ${month}, ${step as string}) on conflict do nothing`;
    } else {
      await query`delete from office_papers where client_id = ${clientId} and month = ${month} and step = ${step as string}`;
    }
    return NextResponse.json({ ok: true });
  });
}
