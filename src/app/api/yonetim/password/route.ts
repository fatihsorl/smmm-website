import { NextResponse } from "next/server";
import { cleanText, db, fail, hashPassword, passwordMatches } from "@/lib/masraf/server";
import { verifyPassword } from "@/lib/admin-auth";
import { ownerHash, startOwnerSession, withOwner } from "@/lib/office/server";

export async function POST(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const next = cleanText(body?.next, 200);
    if (next.length < 10) {
      return fail("Yeni şifre en az 10 karakter olsun.", 400);
    }
    if (verifyPassword(next)) {
      return fail("Bu şifre fatura panelinde ortak kullanılıyor, başka bir şifre seçin.", 400);
    }
    const stored = await ownerHash();
    if (!stored || !(await passwordMatches(cleanText(body?.current, 200), stored))) {
      return fail("Şu anki şifre hatalı.", 400);
    }
    const sql = db();
    // Diğer cihazlardaki oturumlar da kapanır.
    await sql.transaction([
      sql`update office_owner set password_hash = ${await hashPassword(next)}`,
      sql`delete from office_sessions`,
    ]);
    const response = NextResponse.json({ ok: true });
    await startOwnerSession(response);
    return response;
  });
}
