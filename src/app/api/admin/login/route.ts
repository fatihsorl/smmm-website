import { NextResponse } from "next/server";
import {
  applySessionCookie,
  createSessionToken,
  isAdminConfigured,
  isAllowedOrigin,
  verifyPassword,
} from "@/lib/admin-auth";
import { cleanText, passwordMatches } from "@/lib/masraf/server";
import {
  clearAttempts,
  endOwnerSession,
  ownerHash,
  startOwnerSession,
  takeAttempt,
} from "@/lib/office/server";

const message = (text: string, status: number) => NextResponse.json({ message: text }, { status });

/**
 * Tek şifre alanı iki kapıyı açar: ortak şifre yalnızca fatura ekranlarını,
 * müşavirin kendi şifresi ek olarak beyanname takibini.
 */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return message("Geçersiz istek.", 403);
  }
  if (!isAdminConfigured()) {
    return message("ADMIN_PASSWORD ortam değişkeni tanımlı değil.", 500);
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = cleanText(body?.password, 200);

  try {
    // Veritabanı yanıt vermezse fatura ekranları yine açılabilsin.
    if (!(await takeAttempt(ip).catch(() => true))) {
      return message("Çok fazla deneme. 15 dakika sonra tekrar deneyin.", 429);
    }
    const response = NextResponse.json({ ok: true });
    if (verifyPassword(password)) {
      await endOwnerSession(response).catch(() => undefined);
      applySessionCookie(response, createSessionToken());
    } else {
      const stored = await ownerHash();
      if (!stored || !(await passwordMatches(password, stored))) {
        return message("Şifre hatalı.", 401);
      }
      await startOwnerSession(response);
    }
    await clearAttempts(ip).catch(() => undefined);
    return response;
  } catch (error) {
    console.error("Admin login error:", error instanceof Error ? error.message : "bilinmeyen");
    return message("Giriş yapılamadı, biraz sonra tekrar deneyin.", 500);
  }
}
