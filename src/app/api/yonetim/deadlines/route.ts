import { NextResponse } from "next/server";
import { cleanText, fail, isUuid } from "@/lib/masraf/server";
import { loadDeadlines } from "@/lib/office/deadlines-server";
import { query, withOwner } from "@/lib/office/server";
import { REPEATS } from "@/lib/office/tasks";
import { isDay } from "@/lib/office/work";

export async function GET(request: Request) {
  return withOwner(request, async (office) =>
    NextResponse.json(await loadDeadlines(office.id), { headers: { "Cache-Control": "no-store" } }));
}

/** Ekler ya da değiştirir. Mükellef seçildiyse bu ofisin mükellefi olmalıdır. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const title = cleanText(body?.title, 200);
    if (!body || !isUuid(body.id) || !title || !isDay(body.due)) {
      return fail("İşin adını ve bitiş gününü yazın.", 400);
    }
    const { repeat, until, day, clientId } = body;
    if (
      !Object.hasOwn(REPEATS, String(repeat)) || (until !== "" && !isDay(until)) || (clientId !== "" && !isUuid(clientId)) ||
      !Number.isInteger(day) || Number(day) < 1 || Number(day) > 31
    ) {
      return fail("Bilgiler eksik.", 400);
    }
    const owner = clientId || null;
    const data = JSON.stringify({ title, due: body.due, repeat, until: repeat ? until : "", day, note: cleanText(body.note, 2000), done: body.done === true });
    const saved = await query`
      insert into office_deadlines (id, office_id, client_id, data)
      select ${body.id}::uuid, ${office.id}::uuid, ${owner}::uuid, ${data}::jsonb
      where ${owner}::uuid is null or exists (select 1 from office_clients where id = ${owner}::uuid and office_id = ${office.id}::uuid)
      on conflict (id) do update set client_id = excluded.client_id, data = excluded.data
        where office_deadlines.office_id = excluded.office_id
      returning 1`;
    return saved.length ? NextResponse.json({ ok: true }) : fail("Kayıt bulunamadı. Sayfayı yenileyin.", 404);
  });
}

export async function DELETE(request: Request) {
  return withOwner(request, async (office) => {
    const id = new URL(request.url).searchParams.get("id");
    if (!isUuid(id)) {
      return fail("Kayıt bulunamadı.", 400);
    }
    await query`delete from office_deadlines where id = ${id} and office_id = ${office.id}`;
    return NextResponse.json({ ok: true });
  });
}
