import { NextResponse } from "next/server";
import { db, fail, isUuid, withUser } from "@/lib/masraf/server";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withUser(request, async (user) => {
    const { id } = await params;
    if (!isUuid(id)) {
      return fail("Kayıt bulunamadı.", 404);
    }
    await db()`delete from entries where id = ${id} and user_id = ${user.id}`;
    return NextResponse.json({ ok: true });
  });
}
