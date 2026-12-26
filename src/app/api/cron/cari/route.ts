import { NextRequest, NextResponse } from "next/server";
import { remindDue } from "@/lib/office/cari-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Hafta içi sabah, iki aylık ücreti geciken mükelleflere hatırlatma gönderir. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  try {
    const result = await remindDue();
    console.log("[cari]", JSON.stringify(result));
    return NextResponse.json(result, { status: result.failed ? 500 : 200 });
  } catch (error) {
    console.error("[cari]", error instanceof Error ? error.message : "bilinmeyen");
    return NextResponse.json({ error: "Hatırlatmalar gönderilemedi" }, { status: 500 });
  }
}
