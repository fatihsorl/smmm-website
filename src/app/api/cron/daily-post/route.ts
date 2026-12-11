import { NextRequest, NextResponse } from "next/server";
import { fetchRecentAnnouncements } from "@/lib/autoblog/sources";
import { writePostFromSource } from "@/lib/autoblog/writer";
import { commitBlogPost, listBlogSlugs } from "@/lib/autoblog/github";

/**
 * Her sabah Vercel Cron tarafından çağrılır (vercel.json).
 * Son günlerdeki GİB duyurularından henüz yazılmamış olanı seçer, özetini
 * yazdırır, otomatik kontrollerden geçerse master'a commit'ler.
 * Günde en fazla bir yazı yayınlanır.
 *
 * Elle denemek için: /api/cron/daily-post?dry=1 (commit atmaz, yazıyı döndürür).
 * Her iki durumda da "Authorization: Bearer <CRON_SECRET>" başlığı gerekir.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_ATTEMPTS = 3;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }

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

    for (const item of candidates.slice(0, MAX_ATTEMPTS)) {
      const result = await writePostFromSource(item);
      if (!result.ok) {
        log.push(`Atlandı: ${item.key} "${item.title}": ${result.reason}`);
        continue;
      }

      if (dryRun) {
        return NextResponse.json({ published: false, dryRun: true, log, post: result.post });
      }

      const sha = await commitBlogPost(
        result.post.slug,
        result.post.markdown,
        `Blog: ${result.post.title} (otomatik, kaynak: ${item.url})`,
      );
      log.push(`Yayınlandı: ${result.post.slug} (${sha})`);
      return NextResponse.json({ published: true, slug: result.post.slug, log });
    }

    return NextResponse.json({ published: false, log });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[daily-post]", message, log);
    return NextResponse.json({ published: false, error: message, log }, { status: 500 });
  }
}
