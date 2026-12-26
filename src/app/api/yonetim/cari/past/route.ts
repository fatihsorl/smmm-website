import { NextResponse } from "next/server";
import { db, fail, isUuid } from "@/lib/masraf/server";
import { isMonth } from "@/lib/office/rules";
import { withOwner } from "@/lib/office/server";
import { isoDay } from "@/lib/tax-calendar";

const readAmounts = (value: unknown, isKey: (key: string) => boolean): Record<string, number> | null => {
  const rows = value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : null;
  return rows && rows.length <= 240 && rows.every(([key, amount]) =>
    isKey(key) && Number.isSafeInteger(amount) && Number(amount) > 0 && Number(amount) < 1e12)
    ? Object.fromEntries(rows)
    : null;
};

/** Ödenmemiş eski ayları ve yıllık e-Defter ücretlerini topluca yazar; gönderilmeyen silinir. */
export async function PUT(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const clientId = body?.clientId;
    const current = isoDay(new Date()).slice(0, 7);
    const months = readAmounts(body?.months, (key) => isMonth(key) && key <= current);
    const ledgers = readAmounts(body?.ledgers, (key) => /^20\d\d$/.test(key) && key <= current.slice(0, 4));
    if (!isUuid(clientId) || !months || !ledgers) {
      return fail("Bilgiler eksik ya da geçersiz.", 400);
    }
    const saved = await db()`
      update office_accounts set past = ${JSON.stringify(months)}::jsonb, ledgers = ${JSON.stringify(ledgers)}::jsonb
      where client_id = ${clientId} returning 1`;
    return saved.length ? NextResponse.json({ ok: true }) : fail("Önce bu mükellefin takibini başlatın.", 404);
  });
}
