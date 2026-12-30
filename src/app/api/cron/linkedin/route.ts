import { NextRequest, NextResponse } from "next/server";
import {
  countFeedPosts,
  findInstagramChannel,
  findLinkedinPage,
  listDeliveries,
  publishDocument,
  uploadMedia,
} from "@/lib/instagram/buffer";
import { CARD_SIZES } from "@/lib/instagram/card";
import { getCarousels } from "@/lib/instagram/carousel";
import { renderCarouselJpegs } from "@/lib/instagram/carousel-card";
import {
  jpegsToPdf,
  LINKEDIN_MAX_AGE_DAYS,
  linkedinDue,
  linkedinText,
  pickForLinkedin,
} from "@/lib/instagram/linkedin";

/**
 * Instagram'da çıkan son kaydırmalı gönderiyi iki günde bir LinkedIn şirket
 * sayfasında PDF olarak paylaşır. Vercel Cron her gün 11.00'de çağırır
 * (vercel.json, bir saate kadar gecikebilir); günü değilse paylaşmaz.
 *
 * - ?dry=1    Paylaşmaz, sıradaki gönderiyi gösterir.
 * - ?draft=1  Sıradaki gönderiyi yayınlamadan Buffer'a taslak olarak kaydeder.
 *
 * "Authorization: Bearer <CRON_SECRET>" başlığı gerekir.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  if (!process.env.BUFFER_API_KEY) {
    return NextResponse.json({ shared: false, reason: "BUFFER_API_KEY tanımlı değil" });
  }

  try {
    const [instagram, page] = await Promise.all([findInstagramChannel(), findLinkedinPage()]);
    const since = new Date(Date.now() - LINKEDIN_MAX_AGE_DAYS * 86_400_000);
    const [onInstagram, onLinkedin] = await Promise.all([
      listDeliveries(instagram, since),
      // Instagram'da yeni çıkan ama LinkedIn'e daha önce konan bir gönderi yinelenmesin.
      listDeliveries(page, new Date(since.getTime() - LINKEDIN_MAX_AGE_DAYS * 86_400_000)),
    ]);
    const carousel = pickForLinkedin(getCarousels(), onInstagram, onLinkedin);
    const due = linkedinDue(onLinkedin);
    const draft = request.nextUrl.searchParams.get("draft") === "1";
    const status = { page: page.name, due, next: carousel?.slug ?? null };

    if (request.nextUrl.searchParams.get("dry") === "1") {
      return NextResponse.json({
        shared: false,
        dryRun: true,
        ...status,
        text: carousel ? linkedinText(carousel.caption) : null,
        failed: onLinkedin.filter(({ status }) => status === "error"),
      });
    }
    if (!carousel || (!due && !draft)) {
      const reason = carousel ? "İki gün dolmadı" : "Paylaşılacak gönderi yok";
      console.log("[linkedin]", reason, JSON.stringify(status));
      return NextResponse.json({ shared: false, reason, ...status });
    }

    // Kapaklar sırayla mavi ve beyaz.
    const theme = (await countFeedPosts(page, new Date(0))) % 2 === 0 ? "blue" : "white";
    const title = carousel.slides[0].title.replace(/\.$/, "");
    const pdf = jpegsToPdf(await renderCarouselJpegs(carousel, theme), CARD_SIZES.post, title);
    const assetId = await uploadMedia(page, new Uint8Array(pdf).buffer, `${carousel.slug}.pdf`, 30_000);
    const postId = await publishDocument(page, linkedinText(carousel.caption), assetId, title, draft);
    const result = { shared: !draft, draft, slug: carousel.slug, theme, postId };
    console.log("[linkedin] Buffer kabul etti:", JSON.stringify(result));
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[linkedin]", message);
    return NextResponse.json({ shared: false, error: message }, { status: 500 });
  }
}
