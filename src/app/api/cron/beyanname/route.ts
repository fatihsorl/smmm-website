import { NextRequest, NextResponse } from "next/server";
import { getTransporter } from "@/lib/mail";
import { composeMail } from "@/lib/office/cari";
import { envelope } from "@/lib/office/cari-server";
import { loadOfficeData } from "@/lib/office/data";
import { missingFilings, missingMail } from "@/lib/office/missing";
import { FIRST_OFFICE } from "@/lib/office/schema";
import { query, toOffice } from "@/lib/office/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Her sabah, verilmeyen beyannameleri Soral Danışmanlık'ın kendi adresine yazar; mükellefe bir şey gitmez. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  try {
    const [row] = await query`select id, name, email, receipt_limit from offices where id = ${FIRST_OFFICE}`;
    const { clients, marks, official, today } = await loadOfficeData(FIRST_OFFICE);
    const mail = missingMail(missingFilings(clients, marks, official, today), today);
    if (!mail) {
      return NextResponse.json({ sent: false });
    }
    const transporter = getTransporter();
    const to = process.env.SMTP_USER;
    if (!row || !transporter || !to) {
      throw new Error("e-posta hesabı tanımlı değil");
    }
    await transporter.sendMail({
      ...envelope(toOffice(row)),
      to,
      ...composeMail(mail, { ...mail, auto: false, payment: false, paymentInfo: "", signature: "", logo: false }, false),
    });
    return NextResponse.json({ sent: true });
  } catch (error) {
    console.error("[beyanname]", (error as { code?: string }).code ?? (error instanceof Error ? error.message : "bilinmeyen"));
    return NextResponse.json({ error: "Mail gönderilemedi" }, { status: 500 });
  }
}
