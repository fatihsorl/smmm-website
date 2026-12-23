import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { findInstagramChannel, listDeliveries, publishReel, uploadMedia } from "@/lib/instagram/buffer";

/**
 * Tek seferlik Reels paylaşımı: yalnızca LAST_DAY'e kadar ve bir kez paylaşır.
 * `vercel crons run /api/cron/reels` ile elle başlatılır. Instagram'a
 * iletilemeyen deneme, görev yeniden çalışınca tekrarlanır (en fazla üç kez).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LAST_DAY = "2026-12-26";
const TITLE = "Belgeler geldikten sonra neler oluyor?";
const COVER_MS = 4500;
const CAPTION = `${TITLE}

1. Belgeler mükelleften gelir
2. Kontrol edilir
3. Muhasebe kayıtlarına işlenir
4. Beyannameler hazırlanır ve son kontroller yapılır
5. GİB'e gönderilir, onaylanır
6. Ödeme günü mükellefe hatırlatılır

Vergi ve SGK rehberleri: soraldanismanlik.com/blog

Genel bilgilendirme amaçlıdır, süreç işletmeye göre değişebilir. Videodaki tutarlar örnektir.

#muhasebe #malimüşavir #beyanname #kdv #vergi`;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  if (today > LAST_DAY) {
    return NextResponse.json({ shared: false, reason: "Bu videonun süresi geçti" });
  }

  try {
    const channel = await findInstagramChannel();
    const recent = await listDeliveries(channel, new Date(Date.now() - 7 * 86_400_000));
    const earlier = recent.filter((post) => post.text.includes(TITLE));
    if (earlier.length) console.log("[reels] durum:", JSON.stringify(earlier));
    if (earlier.some((post) => post.status !== "error") || earlier.length >= 3) {
      return NextResponse.json({ shared: false, reason: "Yeniden paylaşılmadı", earlier });
    }
    const file = path.join(process.cwd(), "src", "assets", "instagram", "reels-muhasebe-sureci.mp4");
    const assetId = await uploadMedia(channel, new Uint8Array(fs.readFileSync(file)).buffer, "reels.mp4");
    const postId = await publishReel(channel, CAPTION, assetId, COVER_MS);
    console.log("[reels] Buffer kabul etti:", postId);
    return NextResponse.json({ shared: true, postId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[reels]", message);
    return NextResponse.json({ shared: false, error: message }, { status: 500 });
  }
}
