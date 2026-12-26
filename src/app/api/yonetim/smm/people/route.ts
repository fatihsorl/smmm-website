import { NextResponse } from "next/server";
import { cleanText, db, fail, isUuid } from "@/lib/masraf/server";
import { withOwner } from "@/lib/office/server";

export async function POST(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const name = cleanText(body?.name, 80);
    if (!body || !isUuid(body.id) || !name) {
      return fail("Kişinin adını yazın.", 400);
    }
    const person = {
      name,
      taxNo: cleanText(body.taxNo, 20),
      tckn: cleanText(body.tckn, 20),
      note: cleanText(body.note, 200),
    };
    await db()`insert into office_people (id, data) values (${body.id}, ${JSON.stringify(person)}::jsonb)
      on conflict (id) do update set data = excluded.data`;
    return NextResponse.json({ ok: true });
  });
}

/** Yalnızca hiç makbuzu olmayan kişi listeden çıkarılabilir. */
export async function DELETE(request: Request) {
  return withOwner(request, async () => {
    const id = new URL(request.url).searchParams.get("id");
    const rows = isUuid(id)
      ? await db()`delete from office_people where id = ${id}
          and not exists (select 1 from office_receipts where owner_id = ${id}) returning 1`
      : [];
    return rows.length ? NextResponse.json({ ok: true }) : fail("Makbuzu olan kişi listeden çıkarılamaz.", 400);
  });
}
