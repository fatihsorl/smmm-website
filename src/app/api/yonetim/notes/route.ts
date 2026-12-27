import { NextResponse } from "next/server";
import { cleanText, fail, isUuid } from "@/lib/masraf/server";
import { query, withOwner } from "@/lib/office/server";

export async function GET(request: Request) {
  return withOwner(request, async (office) => {
    const rows = await query`select id, title, body, created_at from office_notes where office_id = ${office.id} order by created_at desc`;
    return NextResponse.json(
      rows.map((row) => ({ id: row.id, title: row.title, body: row.body, at: new Date(row.created_at).toISOString() })),
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}

export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const input = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const title = cleanText(input?.title, 200);
    if (!isUuid(input?.id) || !title) {
      return fail("Nota bir başlık yazın.", 400);
    }
    // Düzenlenen notun eklendiği gün değişmez.
    const saved = await query`
      insert into office_notes (id, office_id, title, body) values (${input.id}, ${office.id}, ${title}, ${cleanText(input.body, 20000)})
      on conflict (id) do update set title = excluded.title, body = excluded.body
        where office_notes.office_id = excluded.office_id
      returning 1`;
    return saved.length ? NextResponse.json({ ok: true }) : fail("Not bulunamadı.", 404);
  });
}

export async function DELETE(request: Request) {
  return withOwner(request, async (office) => {
    const id = new URL(request.url).searchParams.get("id");
    if (!isUuid(id)) {
      return fail("Not bulunamadı.", 400);
    }
    await query`delete from office_notes where id = ${id} and office_id = ${office.id}`;
    return NextResponse.json({ ok: true });
  });
}
