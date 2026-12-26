import { NextResponse } from "next/server";
import { db, fail, isUuid } from "@/lib/masraf/server";
import { isMonth } from "@/lib/office/rules";
import { withOwner } from "@/lib/office/server";
import { isoDay } from "@/lib/tax-calendar";

/** Takip başlamadan önceki ödenmemiş ayları topluca yazar; gönderilmeyen ay silinir. */
export async function PUT(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientId, months } = body ?? {};
    const rows = months && typeof months === "object" && !Array.isArray(months) ? Object.entries(months) : null;
    const current = isoDay(new Date()).slice(0, 7);
    const valid = rows && rows.length <= 240 && rows.every(([month, amount]) =>
      isMonth(month) && month <= current && Number.isSafeInteger(amount) && Number(amount) > 0 && Number(amount) < 1e12);
    if (!isUuid(clientId) || !valid) {
      return fail("Bilgiler eksik ya da geçersiz.", 400);
    }
    const saved = await db()`
      update office_accounts set past = ${JSON.stringify(Object.fromEntries(rows))}::jsonb
      where client_id = ${clientId} returning 1`;
    return saved.length ? NextResponse.json({ ok: true }) : fail("Önce bu mükellefin takibini başlatın.", 404);
  });
}
