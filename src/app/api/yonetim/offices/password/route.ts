import { NextResponse } from "next/server";
import { fail, hashPassword, isUuid } from "@/lib/masraf/server";
import { FIRST_OFFICE } from "@/lib/office/schema";
import { newPassword, officeDb, withAdmin } from "@/lib/office/server";

/** Şifresini unutan ofise yenisini üretir ve açık oturumlarını kapatır. */
export async function POST(request: Request) {
  return withAdmin(request, async () => {
    const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
    if (!isUuid(body?.id) || body.id === FIRST_OFFICE) {
      return fail("Ofis bulunamadı.", 400);
    }
    const password = newPassword();
    const sql = await officeDb();
    const [users] = await sql.transaction([
      sql`update office_users set password_hash = ${await hashPassword(password)} where office_id = ${body.id} returning username`,
      sql`delete from office_sessions where user_id in (select id from office_users where office_id = ${body.id})`,
    ]);
    return users.length
      ? NextResponse.json({ username: users[0].username, password }, { headers: { "Cache-Control": "no-store" } })
      : fail("Ofis bulunamadı.", 404);
  });
}
