import { NextResponse } from "next/server";
import { cleanText, fail, isUuid } from "@/lib/masraf/server";
import { isMonth } from "@/lib/office/rules";
import { takeAttempt, withOwner } from "@/lib/office/server";
import { loadSlips, saveSlipTemplate, sendSlips } from "@/lib/office/slip-server";
import { MAX_SLIP_BYTES, MAX_SLIPS, SLIP_FILES, SLIP_KINDS, slipProblem } from "@/lib/office/slips";

export const maxDuration = 45;

export async function GET(request: Request) {
  return withOwner(request, async (office) => NextResponse.json(await loadSlips(office)));
}

/** Hazır metni kaydeder. */
export async function PUT(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const template = { subject: cleanText(body?.subject, 150), body: cleanText(body?.body, 4000) };
    const kind = SLIP_KINDS.find((item) => item === body?.kind);
    const problem = kind ? slipProblem(template) : "Sayfa eskimiş, yenileyip tekrar deneyin.";
    if (!kind || problem) {
      return fail(problem, 400);
    }
    await saveSlipTemplate(office.id, kind, template);
    return NextResponse.json({ ok: true });
  });
}

/** Bir mükellefe tahakkuklarını yollar. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const form = await request.formData().catch(() => null);
    const clientId = form?.get("clientId");
    const month = form?.get("month");
    const files = (form?.getAll("files") ?? []).filter((item): item is File => item instanceof File);
    const subject = cleanText(form?.get("subject"), 200).replace(/\s+/g, " ");
    const body = cleanText(form?.get("body"), 8000);
    if (!form || !isUuid(clientId) || !isMonth(month) || !subject || !body || !files.length) {
      return fail("Bilgiler eksik. Sayfayı yenileyip tekrar deneyin.", 400);
    }
    if (files.length > MAX_SLIPS || files.reduce((sum, file) => sum + file.size, 0) > MAX_SLIP_BYTES) {
      return fail(`Bir mailde en çok ${MAX_SLIPS} dosya ve toplam 4 MB gönderilebilir.`, 400);
    }
    const contents = await Promise.all(files.map(async (file) => ({
      name: file.name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, " ").trim().slice(-120) || "tahakkuk.pdf",
      content: Buffer.from(await file.arrayBuffer()),
    })));
    if (contents.some(({ name, content }) => !SLIP_FILES.test(name) || (/\.pdf$/i.test(name) && content.subarray(0, 5).toString("latin1") !== "%PDF-"))) {
      return fail("Yalnızca PDF, Excel ve Word dosyası gönderilebilir.", 400);
    }
    if (!(await takeAttempt(`tahakkuk:${office.id}`, 200))) {
      return fail("Kısa sürede çok mail gönderildi. 15 dakika sonra devam edin.", 429);
    }
    const problem = await sendSlips(office, clientId, {
      subject, body, month, files: contents, again: form.get("again") === "1",
    });
    return problem ? fail(problem, 409) : NextResponse.json({ ok: true });
  });
}
