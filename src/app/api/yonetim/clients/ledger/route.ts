import { NextResponse } from "next/server";
import { db, fail, isUuid } from "@/lib/masraf/server";
import { isFee, withOwner } from "@/lib/office/server";

/** Yıllık e-Defter ücretlerini topluca yazar; mükellefin diğer bilgilerine dokunmaz. */
export async function PUT(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as { fees?: unknown } | null;
    const fees = body?.fees && typeof body.fees === "object" ? Object.entries(body.fees) : [];
    if (!fees.length || fees.length > 500 || !fees.every(([id, fee]) => isUuid(id) && isFee(fee))) {
      return fail("Tutar geçersiz.", 400);
    }
    await db()`
      update office_clients c set data = jsonb_set(c.data, '{ledgerFee}', f.value)
      from jsonb_each(${JSON.stringify(Object.fromEntries(fees))}::jsonb) f
      where c.id = f.key::uuid`;
    return NextResponse.json({ ok: true });
  });
}
