import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { findInstagramChannel, listSharedPosts, publishNow, uploadJpeg } from "@/lib/instagram/buffer";

/**
 * Tek seferlik cuma hikâyesi: yalnızca SHARE_DAY günü ve bir kez paylaşır.
 * Vercel Cron Jobs sayfasındaki Run ile elle başlatılır.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SHARE_DAY = "2026-12-18";
const CAPTION = "Hayırlı Cumalar. Kazancınız bereketli, işleriniz hayırlı, gönlünüz huzurlu olsun.";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  if (today !== SHARE_DAY) {
    return NextResponse.json({ shared: false, reason: "Bu hikâyenin günü değil" });
  }

  try {
    const channel = await findInstagramChannel();
    const recent = await listSharedPosts(channel, new Date(Date.now() - 2 * 86_400_000));
    if (recent.some((post) => post.text.includes("Hayırlı Cumalar"))) {
      return NextResponse.json({ shared: false, reason: "Zaten paylaşıldı" });
    }
    const file = path.join(process.cwd(), "src", "assets", "instagram", "cuma-hikayesi.jpg");
    const bytes = new Uint8Array(fs.readFileSync(file));
    const assetId = await uploadJpeg(channel, bytes.buffer, "cuma-hikayesi.jpg");
    const storyId = await publishNow(channel, "story", CAPTION, assetId, "Hayırlı Cumalar");
    return NextResponse.json({ shared: true, storyId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[cuma]", message);
    return NextResponse.json({ shared: false, error: message }, { status: 500 });
  }
}
