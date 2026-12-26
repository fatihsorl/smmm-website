import { NextResponse } from "next/server";
import { isAllowedOrigin } from "@/lib/request-origin";
import { fail } from "@/lib/masraf/server";
import { endOwnerSession } from "@/lib/office/server";

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return fail("Geçersiz istek.", 403);
  }
  const response = NextResponse.json({ ok: true });
  // Veritabanına ulaşılamasa da çerez silinir ve çıkış tamamlanır.
  await endOwnerSession(response).catch(() => undefined);
  return response;
}
