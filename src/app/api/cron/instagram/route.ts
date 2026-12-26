import { after, NextRequest, NextResponse } from "next/server";
import { readBlogMarkdown } from "@/lib/autoblog/github";
import { getAllPosts, parsePost, type BlogPostMeta } from "@/lib/blog";
import {
  countFeedPosts,
  findInstagramChannel,
  listSharedPosts,
  publishNow,
  uploadJpeg,
  type BufferChannel,
} from "@/lib/instagram/buffer";
import { renderCardJpeg, type CardTheme } from "@/lib/instagram/card";
import {
  buildCaption,
  isShared,
  MAX_AGE_DAYS,
  pickNextPost,
  sharedToday,
  THEME_START,
  themeForIndex,
} from "@/lib/instagram/queue";

/**
 * Blog yazılarını Buffer üzerinden Instagram'da gönderi olarak paylaşır.
 * Hikâyeler elle eklenir, otomatik paylaşılmaz.
 *
 * - ?slugs=a,b  Sabahki blog görevi yeni yazıları yayınlar yayınlamaz çağırır.
 *               Hemen 202 döner, paylaşım arka planda sürer.
 * - parametresiz  Öğlen Vercel Cron çağırır (vercel.json). O gün hiç paylaşım
 *               yapılmadıysa sıradaki paylaşılmamış yazıyı gönderir.
 * - ?dry=1      Paylaşmaz, sıradaki yazıyı gösterir.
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
    after(() => shareFresh(slugs));
    return NextResponse.json({ accepted: slugs }, { status: 202 });
  }

  try {
    const channel = await findInstagramChannel();
    const posts = getAllPosts();
    const shared = await recentShares(channel);
    const post = pickNextPost(posts, shared);
    if (request.nextUrl.searchParams.get("dry") === "1") {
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
