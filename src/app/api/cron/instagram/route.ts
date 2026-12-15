import { NextRequest, NextResponse } from "next/server";
import { getAllPosts } from "@/lib/blog";
import {
  findInstagramChannel,
  listSharedPosts,
  publishNow,
  uploadJpeg,
} from "@/lib/instagram/buffer";
import { buildCaption, MAX_AGE_DAYS, pickNextPost } from "@/lib/instagram/queue";
import { absoluteUrl } from "@/lib/seo";

/**
 * Her gün Vercel Cron tarafından çağrılır (vercel.json). Henüz paylaşılmamış
 * bir blog yazısını Buffer üzerinden Instagram'da gönderi ve hikâye olarak
 * paylaşır. Günde en fazla bir yazı gider.
 *
 * Elle denemek için: /api/cron/instagram?dry=1 (paylaşmaz, sıradakini gösterir).
 * "Authorization: Bearer <CRON_SECRET>" başlığı gerekir.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function fetchCard(format: "post" | "story", slug: string) {
  const response = await fetch(absoluteUrl(`/api/instagram/${format}/${slug}`), {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/jpeg")) {
    throw new Error(`Görsel alınamadı (${format}): HTTP ${response.status}`);
  }
  return response.arrayBuffer();
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  if (!process.env.BUFFER_API_KEY) {
    return NextResponse.json({ shared: false, reason: "BUFFER_API_KEY tanımlı değil" });
  }

  try {
    const channel = await findInstagramChannel();
    const since = new Date(Date.now() - (MAX_AGE_DAYS + 2) * 86_400_000);
    const post = pickNextPost(getAllPosts(), await listSharedPosts(channel, since));
    if (!post) {
      return NextResponse.json({ shared: false, reason: "Paylaşılacak yeni yazı yok" });
    }

    const caption = buildCaption(post);
    if (request.nextUrl.searchParams.get("dry") === "1") {
      return NextResponse.json({ shared: false, dryRun: true, channel: channel.name, slug: post.slug, caption });
    }

    const share = async (format: "post" | "story") => {
      const bytes = await fetchCard(format, post.slug);
      const assetId = await uploadJpeg(channel, bytes, `${format}.jpg`);
      return publishNow(channel, format, caption, assetId, post.title);
    };

    const postId = await share("post");

    // Hikâye başarısız olursa gönderi yine yayında kalır, yalnızca kaydedilir.
    let storyId: string | null = null;
    let storyError: string | undefined;
    try {
      storyId = await share("story");
    } catch (error) {
      storyError = error instanceof Error ? error.message : String(error);
      console.error("[instagram] hikâye:", storyError);
    }
    return NextResponse.json({ shared: true, slug: post.slug, postId, storyId, storyError });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[instagram]", message);
    return NextResponse.json({ shared: false, error: message }, { status: 500 });
  }
}
