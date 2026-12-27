import { NextResponse } from "next/server";
import { cleanText, fail, hashPassword, passwordMatches } from "@/lib/masraf/server";
import { startOwnerSession, officeDb, withOwner } from "@/lib/office/server";

export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const next = cleanText(body?.next, 200);
    if (next.length < 10) {
      return fail("Yeni şifre en az 10 karakter olsun.", 400);
    }
    const sql = await officeDb();
    const [user] = await sql`select password_hash from office_users where id = ${office.userId}`;
    if (!user || !(await passwordMatches(cleanText(body?.current, 200), user.password_hash))) {
      return fail("Şu anki şifre hatalı.", 400);
    }
    // Diğer cihazlardaki oturumlar da kapanır.
    await sql.transaction([
      sql`update office_users set password_hash = ${await hashPassword(next)} where id = ${office.userId}`,
      sql`delete from office_sessions where user_id = ${office.userId}`,
    ]);
    const response = NextResponse.json({ ok: true });
    await startOwnerSession(response, office.userId);
    return response;
  });
}
