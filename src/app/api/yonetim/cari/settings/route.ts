import { NextResponse } from "next/server";
import { cleanText, fail } from "@/lib/masraf/server";
import { settingsProblem, type CariSettings } from "@/lib/office/cari";
import { saveSettings, sendTest } from "@/lib/office/cari-server";
import { withOwner } from "@/lib/office/server";

export const maxDuration = 30;

/** Ayarları denetler; hatalıysa hata metni döner. */
async function readSettings(request: Request): Promise<Omit<CariSettings, "logo"> | string> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof body?.auto !== "boolean" || typeof body.payment !== "boolean") {
    return "Bilgiler eksik. Sayfayı yenileyip tekrar deneyin.";
  }
  const settings = {
    auto: body.auto,
    payment: body.payment,
    paymentInfo: cleanText(body.paymentInfo, 500),
    subject: cleanText(body.subject, 150),
    body: cleanText(body.body, 4000),
    signature: cleanText(body.signature, 800),
  };
  return settingsProblem(settings) || settings;
}

export async function PUT(request: Request) {
  return withOwner(request, async (office) => {
    const settings = await readSettings(request);
    if (typeof settings === "string") {
      return fail(settings, 400);
    }
    await saveSettings(office.id, settings);
    return NextResponse.json({ ok: true });
  });
}

/** Kaydetmeden, panelin kendi adresine deneme maili. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const settings = await readSettings(request);
    if (typeof settings === "string") {
      return fail(settings, 400);
    }
    const problem = await sendTest(office, settings);
    return problem ? fail(problem, 409) : NextResponse.json({ ok: true });
  });
}
