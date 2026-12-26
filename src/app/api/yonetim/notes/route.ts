import { NextResponse } from "next/server";
import { cleanText, db, fail, isUuid } from "@/lib/masraf/server";
import { withOwner } from "@/lib/office/server";

export async function GET(request: Request) {
  return withOwner(request, async () => {
    const rows = await db()`select id, title, body, created_at from office_notes order by created_at desc`;
    return NextResponse.json(
      rows.map((row) => ({ id: row.id, title: row.title, body: row.body, at: new Date(row.created_at).toISOString() })),
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}

export async function POST(request: Request) {
  return withOwner(request, async () => {
    const input = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const title = cleanText(input?.title, 200);
    if (!isUuid(input?.id) || !title) {
      return fail("Nota bir başlık yazın.", 400);
    }
    // Düzenlenen notun eklendiği gün değişmez.
    await db()`
      insert into office_notes (id, title, body) values (${input.id}, ${title}, ${cleanText(input.body, 20000)})
      on conflict (id) do update set title = excluded.title, body = excluded.body`;
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(request: Request) {
  return withOwner(request, async () => {
    const id = new URL(request.url).searchParams.get("id");
    if (!isUuid(id)) {
      return fail("Not bulunamadı.", 400);
    }
    await db()`delete from office_notes where id = ${id}`;
    return NextResponse.json({ ok: true });
  });
}
