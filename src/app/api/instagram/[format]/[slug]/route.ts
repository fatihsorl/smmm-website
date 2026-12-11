import { getAllPosts, getPost } from "@/lib/blog";
import { renderCardJpeg, type CardFormat } from "@/lib/instagram/card";

/**
 * Yayındaki her blog yazısı için Instagram görseli:
 *   /api/instagram/post/<slug>   → 1080×1350 JPEG
 *   /api/instagram/story/<slug>  → 1080×1920 JPEG
 * Build sırasında üretilir; yeni yazılar commit'lenince deploy ile birlikte oluşur.
 */

export const dynamic = "force-static";
export const dynamicParams = false;

const FORMATS: CardFormat[] = ["post", "story"];

export function generateStaticParams() {
  return getAllPosts().flatMap((post) =>
    FORMATS.map((format) => ({ format, slug: post.slug })),
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ format: string; slug: string }> },
) {
  const { format, slug } = await params;
  const post = getPost(slug);
  if (!post || !FORMATS.includes(format as CardFormat)) {
    return new Response("Bulunamadı", { status: 404 });
  }

  const jpeg = await renderCardJpeg(post, format as CardFormat);
  return new Response(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
