import { NextResponse } from "next/server";
import { getTransporter } from "@/lib/mail";
import { cleanText, fail } from "@/lib/masraf/server";
import { composeMail } from "@/lib/office/cari";
import { envelope } from "@/lib/office/cari-server";
import { loadOfficeData } from "@/lib/office/data";
import { compareFilings, differenceMail, type Filing } from "@/lib/office/ebeyan";
import { isMonth, KINDS } from "@/lib/office/rules";
import { withOwner } from "@/lib/office/server";

export const maxDuration = 30;

function readFiling(value: unknown): Filing | null {
  const item = value as Record<string, unknown> | null;
  const kind = KINDS.find((entry) => entry === item?.kind) ?? null;
  return item && isMonth(item.month)
    ? {
        id: cleanText(item.id, 20), name: cleanText(item.name), taxNo: cleanText(item.taxNo, 10), tckn: cleanText(item.tckn, 11),
        code: cleanText(item.code, 80), kind, month: item.month, approved: item.approved === true,
      }
    : null;
}

/** Farkları ofisin kendi adresine yollar; liste yeniden karşılaştırılır, saklanmaz. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as { filings?: unknown } | null;
    const filings = Array.isArray(body?.filings) ? body.filings.slice(0, 5000).flatMap((item) => readFiling(item) ?? []) : [];
    if (!filings.length) {
      return fail("Önce e-Beyan listesini yapıştırın.", 400);
    }
    const to = office.admin ? process.env.SMTP_USER : office.email;
    const transporter = getTransporter();
    if (!transporter || !to) {
      return fail("Sitenin e-posta hesabı tanımlı değil.", 409);
    }
    const { clients, people, marks } = await loadOfficeData(office.id);
    const mail = differenceMail(compareFilings(filings, clients, people, marks));
    try {
      await transporter.sendMail({
        ...envelope(office),
        to,
        ...composeMail(mail, { ...mail, auto: false, payment: false, paymentInfo: "", signature: "", logo: false }, false),
      });
    } catch (error) {
      console.error("[ebeyan] mail gönderilemedi:", (error as { code?: string }).code ?? "bilinmeyen");
      return fail("Mail gönderilemedi. Sitenin e-posta şifresi eski olabilir.", 409);
    }
    return NextResponse.json({ to });
  });
}
