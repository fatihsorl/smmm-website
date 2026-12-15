import { NextRequest, NextResponse } from "next/server";
import { fetchRecentAnnouncements } from "@/lib/autoblog/sources";
import { writePostFromSource, type GeneratedPost } from "@/lib/autoblog/writer";
import { commitBlogPosts, listBlogSlugs } from "@/lib/autoblog/github";
import { absoluteUrl } from "@/lib/seo";

/**
 * Her sabah Vercel Cron tarafından çağrılır (vercel.json).
 * Son günlerdeki GİB ve SGK duyurularından henüz yazılmamış olanların
 * özetini yazdırır; otomatik kontrollerden geçenleri tek commit'te master'a
 * ekler. Bir çalıştırmada en fazla MAX_POSTS yazı yayınlanır.
 *
 * Elle denemek için: /api/cron/daily-post?dry=1 (commit atmaz, yazıları döndürür).
 * Her iki durumda da "Authorization: Bearer <CRON_SECRET>" başlığı gerekir.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Bir çalıştırmada yayınlanacak en fazla yazı. */
const MAX_POSTS = 3;
/** Denenecek en fazla duyuru (bazıları ilgisiz bulunur ya da kontrolden geçmez). */
const MAX_ATTEMPTS = 6;
/** Süre sınırına yaklaşınca yeni duyuru denenmez, hazır olanlar yayınlanır. */
const TIME_BUDGET_MS = 45_000;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }

  const startedAt = Date.now();
  const dryRun = request.nextUrl.searchParams.get("dry") === "1";
  const log: string[] = [];

  try {
    const [announcements, existing] = await Promise.all([
      fetchRecentAnnouncements(),
      listBlogSlugs(),
    ]);
    const done = (key: string) => existing.some((slug) => slug.startsWith(`${key}-`));
    const candidates = announcements.filter((item) => !done(item.key));
    log.push(`${announcements.length} duyuru, ${candidates.length} yeni`);

    const ready: { post: GeneratedPost; url: string }[] = [];
    for (const item of candidates.slice(0, MAX_ATTEMPTS)) {
      if (ready.length >= MAX_POSTS) break;
      if (Date.now() - startedAt > TIME_BUDGET_MS) {
        log.push("Süre sınırına yaklaşıldı, kalan duyurular yarına kaldı");
        break;
      }
      try {
        const result = await writePostFromSource(item);
        if (result.ok) {
          ready.push({ post: result.post, url: item.url });
          log.push(`Hazır: ${result.post.slug}`);
        } else {
          log.push(`Atlandı: ${item.key} "${item.title}": ${result.reason}`);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        log.push(`Hata: ${item.key} "${item.title}": ${message}`);
      }
    }

    if (ready.length === 0) {
      return NextResponse.json({ published: false, dryRun, log });
    }

    if (dryRun) {
      return NextResponse.json({
        published: false,
        dryRun: true,
        log,
        posts: ready.map(({ post }) => post),
      });
    }

    const message = [
      `Blog: ${ready.length} yeni yazı (otomatik)`,
      "",
      ...ready.map(({ post, url }) => `- ${post.title}\n  Kaynak: ${url}`),
    ].join("\n");
    const sha = await commitBlogPosts(
      ready.map(({ post }) => ({ slug: post.slug, markdown: post.markdown })),
      message,
    );
    log.push(`Yayınlandı: ${ready.length} yazı (${sha})`);

    // Instagram paylaşımını ayrı bir çağrıda başlatır. Başarısız olursa yazı
    // yayında kalır; öğlenki Instagram görevi yeniden dener.
    try {
      const slugs = ready.map(({ post }) => post.slug).join(",");
      const response = await fetch(absoluteUrl(`/api/cron/instagram?slugs=${slugs}`), {
        headers: { Authorization: `Bearer ${secret}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      log.push(`Instagram: HTTP ${response.status}`);
    } catch (error) {
      log.push(`Instagram başlatılamadı: ${error instanceof Error ? error.message : String(error)}`);
    }
    return NextResponse.json({
      published: true,
      slugs: ready.map(({ post }) => post.slug),
      log,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[daily-post]", message, log);
    return NextResponse.json({ published: false, error: message, log }, { status: 500 });
  }
}
