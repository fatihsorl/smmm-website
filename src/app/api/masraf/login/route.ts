import { NextResponse } from "next/server";
import { isAllowedOrigin } from "@/lib/request-origin";
import { cleanText, db, fail, passwordMatches, startSession } from "@/lib/masraf/server";

const MAX_FAILS = 10;

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return fail("Geçersiz istek.", 403);
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const username = cleanText(body?.username, 60).toLowerCase();
    const password = cleanText(body?.password, 200);
    const sql = db();
    // Deneme, şifreye bakılmadan önce sayılır; eşzamanlı denemeler sınırı aşamaz.
    const [user] = await sql`
      update users set
        failed_count = case when locked_until < now() then 1 else failed_count + 1 end,
        locked_until = case
          when locked_until < now() then null
          when failed_count + 1 >= ${MAX_FAILS} then now() + interval '10 minutes'
        end
      where username = ${username} and (locked_until is null or locked_until < now())
      returning id, password_hash`;
    if (!user) {
      const [locked] = await sql`select 1 from users where username = ${username}`;
      return locked
        ? fail("Çok fazla deneme. 10 dakika sonra tekrar deneyin.", 429)
        : fail("Kullanıcı adı veya şifre hatalı.", 401);
    }
    if (!(await passwordMatches(password, user.password_hash))) {
      return fail("Kullanıcı adı veya şifre hatalı.", 401);
    }
    await sql`update users set failed_count = 0, locked_until = null where id = ${user.id}`;
    const response = NextResponse.json({ ok: true });
    await startSession(user.id, response);
    return response;
  } catch (error) {
    console.error("Masraf login error:", error);
    return fail("Giriş yapılamadı, biraz sonra tekrar deneyin.", 500);
  }
}
