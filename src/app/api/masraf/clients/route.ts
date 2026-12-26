import { NextResponse } from "next/server";
import { cleanText, db, fail, isUuid, withUser } from "@/lib/masraf/server";

export async function POST(request: Request) {
  return withUser(request, async (user) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const name = cleanText(body?.name);
    if (!isUuid(body?.id) || !name) {
      return fail("Müvekkil adını yazın.", 400);
    }
    // Aynı istek tekrar gelirse ikinci kayıt açılmaz.
    await db()`
      insert into clients (id, user_id, name, phone, case_no)
      values (${body.id}, ${user.id}, ${name}, ${cleanText(body.phone, 40)}, ${cleanText(body.caseNo, 100)})
      on conflict (id) do nothing`;
    return NextResponse.json({ ok: true });
  });
}
