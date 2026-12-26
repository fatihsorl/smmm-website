import { NextResponse } from "next/server";
import {
  cleanText,
  db,
  fail,
  hashPassword,
  passwordMatches,
  startSession,
  withUser,
} from "@/lib/masraf/server";

export async function POST(request: Request) {
  return withUser(request, async (user) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const next = cleanText(body?.next, 200);
    if (next.length < 10) {
      return fail("Yeni şifre en az 10 karakter olsun.", 400);
    }
    const sql = db();
    const [row] = await sql`select password_hash from users where id = ${user.id}`;
    if (!(await passwordMatches(cleanText(body?.current, 200), row.password_hash))) {
      return fail("Şu anki şifre hatalı.", 400);
    }
    // Diğer cihazlardaki oturumlar da kapanır.
    await sql.transaction([
      sql`update users set password_hash = ${await hashPassword(next)} where id = ${user.id}`,
      sql`delete from sessions where user_id = ${user.id}`,
    ]);
    const response = NextResponse.json({ ok: true });
    await startSession(user.id, response);
    return response;
  });
}
