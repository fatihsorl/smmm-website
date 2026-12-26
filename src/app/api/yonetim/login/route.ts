import { NextResponse } from "next/server";
import { isAllowedOrigin } from "@/lib/admin-auth";
import { cleanText, fail, passwordMatches } from "@/lib/masraf/server";
import { clearAttempts, ownerHash, startOwnerSession, takeAttempt } from "@/lib/office/server";

/** Yalnızca müşavirin kendi şifresini kabul eder; /admin ve /masraf şifreleri burada geçmez. */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return fail("Geçersiz istek.", 403);
  }
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  try {
    if (!(await takeAttempt(ip))) {
      return fail("Çok fazla deneme. 15 dakika sonra tekrar deneyin.", 429);
    }
    const stored = await ownerHash();
    if (!stored || !(await passwordMatches(cleanText(body?.password, 200), stored))) {
      return fail("Şifre hatalı.", 401);
    }
    const response = NextResponse.json({ ok: true });
    await startOwnerSession(response);
    await clearAttempts(ip).catch(() => undefined);
    return response;
  } catch (error) {
    console.error("Yonetim login error:", error instanceof Error ? error.message : "bilinmeyen");
    return fail("Giriş yapılamadı, biraz sonra tekrar deneyin.", 500);
  }
}
