import { after, NextRequest, NextResponse } from "next/server";
import { readBlogMarkdown } from "@/lib/autoblog/github";
import { getAllPosts, parsePost, type BlogPostMeta } from "@/lib/blog";
import {
  countFeedPosts,
  findInstagramChannel,
  listDeliveries,
  listSharedPosts,
  publishCarousel,
  publishNow,
  uploadJpeg,
  type BufferChannel,
} from "@/lib/instagram/buffer";
import { renderCardJpeg, type CardTheme } from "@/lib/instagram/card";
import {
  CAROUSEL_MAX_AGE_DAYS,
  getCarousels,
  pickCarousel,
  shareSlot,
  slideAltText,
  slotTaken,
  type Carousel,
} from "@/lib/instagram/carousel";
import { renderCarouselJpegs } from "@/lib/instagram/carousel-card";
import {
  buildCaption,
  isShared,
  MAX_AGE_DAYS,
  pickNextPost,
  SHARE_BLOG_CARDS,
  sharedToday,
  THEME_START,
  themeForIndex,
} from "@/lib/instagram/queue";

/**
 * Günü gelen onaylı kaydırmalı gönderiyi (content/instagram) Buffer üzerinden
 * Instagram'da paylaşır. Hikâyeler elle eklenir, otomatik paylaşılmaz.
 * Blog yazılarının tek görselli kartları SHARE_BLOG_CARDS ile açılıp kapanır.
 *
 * - ?slugs=a,b  Sabahki blog görevi yeni yazıları yayınlar yayınlamaz çağırır.
 *               Hemen 202 döner, paylaşım arka planda sürer.
 * - parametresiz  Vercel Cron 09.00 ve 15.00'te çağırır (vercel.json), bir saate kadar
 *               gecikebilir. Günü gelen gönderi Buffer'da 10.00'a ya da 16.00'ya kurulur.
 * - ?dry=1      Paylaşmaz, sıradaki gönderiyi ve onay bekleyenleri gösterir.
 *
 * "Authorization: Bearer <CRON_SECRET>" başlığı gerekir.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function recentShares(channel: BufferChannel) {
  return listSharedPosts(channel, new Date(Date.now() - (MAX_AGE_DAYS + 2) * 86_400_000));
}

/** Sıradaki gönderinin renk sırası. Sayılamazsa paylaşım yine de yapılır. */
async function nextThemeIndex(channel: BufferChannel) {
  try {
    return await countFeedPosts(channel, THEME_START);
  } catch (error) {
    console.error("[instagram] renk sırası okunamadı:", messageOf(error));
    return 0;
  }
}

async function sharePost(channel: BufferChannel, post: BlogPostMeta, theme: CardTheme) {
  const bytes = new Uint8Array(await renderCardJpeg(post, "post", theme));
  const assetId = await uploadJpeg(channel, bytes.buffer, "post.jpg");
  const postId = await publishNow(channel, "post", buildCaption(post), assetId, post.title);
  return { slug: post.slug, theme, postId };
}

/** Görseller tek tek yüklenir ki sıraları ve Buffer'ın yükleme sınırı bozulmasın. */
async function shareCarousel(channel: BufferChannel, carousel: Carousel, slot: Date) {
  const theme = themeForIndex(await nextThemeIndex(channel));
  const jpegs = await renderCarouselJpegs(carousel, theme);
  const images: { assetId: string; altText: string }[] = [];
  for (const [index, jpeg] of jpegs.entries()) {
    const assetId = await uploadJpeg(channel, new Uint8Array(jpeg).buffer, `${carousel.slug}-${index + 1}.jpg`);
    images.push({ assetId, altText: slideAltText(carousel.slides[index]) });
  }
  // Saat geçtiyse ya da geçmek üzereyse beklemeden yayınlanır.
  const dueAt = slot.getTime() - Date.now() > 60_000 ? slot : undefined;
  const postId = await publishCarousel(channel, carousel.caption, images, dueAt);
  return { slug: carousel.slug, theme, slides: images.length, dueAt: dueAt?.toISOString() ?? null, postId };
}

/** Az önce commit'lenen yazılar; deploy beklenmeden GitHub'dan okunur. */
async function shareFresh(slugs: string[]) {
  try {
    const channel = await findInstagramChannel();
    const shared = await recentShares(channel);
    let index = await nextThemeIndex(channel);
    for (const slug of slugs) {
      try {
        const { meta } = parsePost(slug, await readBlogMarkdown(slug));
        if (meta.draft || !meta.instagram || isShared(meta, shared)) {
          console.log("[instagram] atlandı:", slug);
          continue;
        }
        const result = await sharePost(channel, meta, themeForIndex(index));
        index += 1;
        console.log("[instagram] paylaşıldı:", JSON.stringify(result));
      } catch (error) {
        console.error("[instagram]", slug, messageOf(error));
      }
    }
  } catch (error) {
    console.error("[instagram]", messageOf(error));
  }
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  if (!process.env.BUFFER_API_KEY) {
    return NextResponse.json({ shared: false, reason: "BUFFER_API_KEY tanımlı değil" });
  }

  const fresh = request.nextUrl.searchParams.get("slugs");
  if (fresh !== null) {
    const slugs = fresh.split(",").filter((slug) => /^[a-z0-9-]+$/.test(slug));
    if (!SHARE_BLOG_CARDS) return NextResponse.json({ accepted: [] });
    after(() => shareFresh(slugs));
    return NextResponse.json({ accepted: slugs }, { status: 202 });
  }

  try {
    const channel = await findInstagramChannel();
    const dryRun = request.nextUrl.searchParams.get("dry") === "1";
    const carousels = getCarousels();
    const since = new Date(Date.now() - (CAROUSEL_MAX_AGE_DAYS + 2) * 86_400_000);
    const deliveries = await listDeliveries(channel, since);
    const carousel = pickCarousel(carousels, deliveries);
    if (dryRun && (carousel || !SHARE_BLOG_CARDS)) {
      return NextResponse.json({
        shared: false,
        dryRun: true,
        channel: channel.name,
        slug: carousel?.slug ?? null,
        caption: carousel?.caption ?? null,
        waitingApproval: carousels.filter((item) => !item.approved).map(({ slug, date }) => ({ slug, date })),
        failed: deliveries.filter(({ status }) => status === "error"),
      });
    }
    if (carousel) {
      const slot = shareSlot();
      if (slotTaken(carousels, deliveries, slot)) {
        return NextResponse.json({ shared: false, reason: "Bu saatin gönderisi zaten hazır" });
      }
      const result = await shareCarousel(channel, carousel, slot);
      console.log("[instagram] Buffer kabul etti:", JSON.stringify(result));
      return NextResponse.json({ shared: true, ...result });
    }
    if (!SHARE_BLOG_CARDS) {
      return NextResponse.json({ shared: false, reason: "Bugün için onaylı gönderi yok" });
    }

    const posts = getAllPosts();
    const shared = await recentShares(channel);
    const post = pickNextPost(posts, shared);
    if (dryRun) {
      return NextResponse.json({
        shared: false,
        dryRun: true,
        channel: channel.name,
        sharedToday: sharedToday(posts, shared),
        slug: post?.slug ?? null,
        theme: themeForIndex(await nextThemeIndex(channel)),
        caption: post ? buildCaption(post) : null,
      });
    }
    if (sharedToday(posts, shared)) {
      return NextResponse.json({ shared: false, reason: "Bugün zaten paylaşım yapıldı" });
    }
    if (!post) {
      return NextResponse.json({ shared: false, reason: "Paylaşılacak yeni yazı yok" });
    }
    const theme = themeForIndex(await nextThemeIndex(channel));
    return NextResponse.json({ shared: true, ...(await sharePost(channel, post, theme)) });
  } catch (error) {
    const message = messageOf(error);
    console.error("[instagram]", message);
    return NextResponse.json({ shared: false, error: message }, { status: 500 });
  }
}
