import { NextResponse } from "next/server";
import { cleanText, fail } from "@/lib/masraf/server";
import { saveSettings } from "@/lib/office/cari-server";
import { withOwner } from "@/lib/office/server";

export async function PUT(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (typeof body?.auto !== "boolean") {
      return fail("Bilgiler eksik.", 400);
    }
    await saveSettings({ auto: body.auto, paymentInfo: cleanText(body.paymentInfo, 500) });
    return NextResponse.json({ ok: true });
  });
}
