import { NextRequest, NextResponse } from "next/server";
import { getTransporter } from "@/lib/mail";
import { loadOfficeData } from "@/lib/office/data";
import { loadDeadlines } from "@/lib/office/deadlines-server";
import { FIRST_OFFICE } from "@/lib/office/schema";
import { waitingMail } from "@/lib/office/waiting-mail";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Her sabah Soral ofisinin verilmemiş beyannamelerini ve süreli işlerini ofisin kendi adresine yollar; mükelleflere ve diğer ofislere bir şey gitmez. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  try {
    let failed = false;
    const [data, deadlines] = await Promise.all([
      loadOfficeData(FIRST_OFFICE),
      // Süreli işler okunamasa da beyanname hatırlatması gider.
      loadDeadlines(FIRST_OFFICE).catch((error) => {
        console.error("[sureli-isler]", error instanceof Error ? error.message : "bilinmeyen");
        failed = true;
        return [];
      }),
    ]);
    const mail = waitingMail(data, deadlines);
    if (!mail) {
      return NextResponse.json({ sent: false }, { status: failed ? 500 : 200 });
    }
    const to = process.env.SMTP_USER;
    const transporter = getTransporter();
    if (!transporter || !to) {
      throw new Error("Sitenin e-posta hesabı tanımlı değil.");
    }
    await transporter.sendMail({ from: process.env.SMTP_FROM ?? to, to, ...mail });
    return NextResponse.json({ sent: true }, { status: failed ? 500 : 200 });
  } catch (error) {
    console.error("[beyanname]", (error as { code?: string }).code ?? (error instanceof Error ? error.message : "bilinmeyen"));
    return NextResponse.json({ error: "Beyanname hatırlatması gönderilemedi" }, { status: 500 });
  }
}
