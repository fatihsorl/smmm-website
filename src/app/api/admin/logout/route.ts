import { NextResponse } from "next/server";
import { clearSessionCookie, isAllowedOrigin } from "@/lib/admin-auth";
import { endOwnerSession } from "@/lib/office/server";

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ message: "Geçersiz istek." }, { status: 403 });
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  // Veritabanına ulaşılamasa da çerezler silinir ve çıkış tamamlanır.
  await endOwnerSession(response).catch(() => undefined);
  return response;
}
