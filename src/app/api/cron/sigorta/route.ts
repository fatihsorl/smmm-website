import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { findInstagramChannel, listDeliveries, publishNow, uploadJpeg } from "@/lib/instagram/buffer";

/**
 * Tek seferlik sigorta gönderisi: yalnızca LAST_DAY'e kadar ve bir kez paylaşır.
 * `vercel crons run /api/cron/sigorta` ile elle başlatılır. Instagram'a
 * iletilemeyen deneme, görev yeniden çalışınca tekrarlanır (en fazla üç kez).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LAST_DAY = "2026-12-27";
const TITLE = "Mesleki sorumluluk sigortamız var.";
const ALT_TEXT =
  "Lacivert zeminde altın çizgili şemsiye. Mesleki sorumluluk sigortamız var. Mükelleflerimizi korumak adına, mali müşavirlik hizmetimiz poliçe şart ve limitleri içinde sigorta güvencesindedir.";
const CAPTION = `${TITLE}

Mükelleflerimizi korumak adına, mali müşavirlik hizmetimiz poliçe şart ve limitleri içinde sigorta güvencesindedir.

Genel bilgilendirme amaçlıdır.

#malimüşavir #muhasebe #meslekisorumluluksigortası`;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  if (today > LAST_DAY) {
    return NextResponse.json({ shared: false, reason: "Bu gönderinin süresi geçti" });
  }

  try {
    const channel = await findInstagramChannel();
    const recent = await listDeliveries(channel, new Date(Date.now() - 7 * 86_400_000));
    const earlier = recent.filter((post) => post.text.includes(TITLE));
    if (earlier.length) console.log("[sigorta] durum:", JSON.stringify(earlier));
    if (earlier.some((post) => post.status !== "error") || earlier.length >= 3) {
      return NextResponse.json({ shared: false, reason: "Yeniden paylaşılmadı", earlier });
    }
    const file = path.join(process.cwd(), "src", "assets", "instagram", "sigorta.jpg");
    const assetId = await uploadJpeg(channel, new Uint8Array(fs.readFileSync(file)).buffer, "sigorta.jpg");
    const postId = await publishNow(channel, "post", CAPTION, assetId, ALT_TEXT);
    console.log("[sigorta] Buffer kabul etti:", postId);
    return NextResponse.json({ shared: true, postId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[sigorta]", message);
    return NextResponse.json({ shared: false, error: message }, { status: 500 });
  }
}
