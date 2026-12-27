import { NextResponse } from "next/server";
import { isAllowedOrigin } from "@/lib/request-origin";
import { cleanText, fail, hashPassword, passwordMatches } from "@/lib/masraf/server";
import { clearAttempts, query, startOwnerSession, takeAttempt } from "@/lib/office/server";

/** Farklı adreslerden aynı hesaba yapılan denemeler de sınırlanır. */
const ACCOUNT_ATTEMPTS = 40;

/** Yalnızca ofis hesaplarını kabul eder; /masraf şifreleri burada geçmez. */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return fail("Geçersiz istek.", 403);
  }
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const body = (await request.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  const username = cleanText(body?.username, 30).toLowerCase();
  const account = `ofis:${username}`;
  try {
    if (!(await takeAttempt(ip)) || !(await takeAttempt(account, ACCOUNT_ATTEMPTS))) {
      return fail("Çok fazla deneme. 15 dakika sonra tekrar deneyin.", 429);
    }
    const [user] = await query`
      select u.id, u.password_hash, o.active from office_users u join offices o on o.id = u.office_id
      where u.username = ${username}`;
    const password = cleanText(body?.password, 200);
    // Hesap yoksa da aynı süre harcanır; hangi kullanıcı adlarının olduğu anlaşılmasın.
    const matches = user ? await passwordMatches(password, user.password_hash) : (await hashPassword(password), false);
    if (!matches) {
      return fail("Kullanıcı adı ya da şifre hatalı.", 401);
    }
    if (!user.active) {
      return fail("Hesabınız kapalı. Soral Danışmanlık ile iletişime geçin.", 403);
    }
    const response = NextResponse.json({ ok: true });
    await startOwnerSession(response, user.id);
    await clearAttempts(ip, account).catch(() => undefined);
    return response;
  } catch (error) {
    console.error("Yonetim login error:", error instanceof Error ? error.message : "bilinmeyen");
    return fail("Giriş yapılamadı, biraz sonra tekrar deneyin.", 500);
  }
}
