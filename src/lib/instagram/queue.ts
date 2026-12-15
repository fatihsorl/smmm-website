import type { BlogPostMeta } from "@/lib/blog";
import { formatPostDate } from "@/lib/blog";
import { localeUrl } from "@/lib/seo";
import type { SharedPost } from "./buffer";

/** Bundan eski yazılar Instagram'a gönderilmez. */
export const MAX_AGE_DAYS = 14;

export function postUrl(slug: string) {
  return localeUrl("tr", `/blog/${slug}`);
}

function hashtag(tag: string) {
  const clean = tag.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]/gu, "");
  return clean ? `#${clean}` : "";
}

export function buildCaption(post: BlogPostMeta) {
  const tags = [...new Set([...post.tags, "mali müşavir", "muhasebe"].map(hashtag))].filter(Boolean);
  return [
    post.title,
    post.description,
    ...(post.source ? [`Resmi duyuru tarihi: ${formatPostDate(post.date)}`] : []),
    `Yazının tamamı: ${postUrl(post.slug)}`,
    "Genel bilgilendirme amaçlıdır.",
    tags.join(" "),
  ].join("\n\n");
}

/**
 * Önceki bir gönderi bu yazının başlığıyla başlıyor ya da adresini içeriyorsa
 * paylaşılmış sayılır (Buffer bağlantıyı kısaltsa bile başlık eşleşir).
 * `reshareAfter` öncesindeki paylaşımlar sayılmaz.
 */
export function isShared(post: BlogPostMeta, shared: SharedPost[]) {
  const url = postUrl(post.slug);
  const ignoreBefore = post.reshareAfter ? Date.parse(post.reshareAfter) : 0;
  return shared.some(
    ({ text, createdAt }) =>
      Date.parse(createdAt) >= ignoreBefore &&
      (text.trimStart().startsWith(post.title) || text.split(/\s+/).includes(url)),
  );
}

/** Bugün (Türkiye saatiyle) herhangi bir blog yazısı paylaşıldı mı? */
export function sharedToday(posts: BlogPostMeta[], shared: SharedPost[], now = new Date()) {
  const day = (date: Date) => date.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  const todays = shared.filter((item) => day(new Date(item.createdAt)) === day(now));
  return posts.some((post) => isShared(post, todays));
}

/**
 * Sıradaki yazı: önce elle yazılmış rehber yazıları, sonra en yeni mevzuat
 * haberi. `instagram: false` olanlar ve taslaklar atlanır.
 */
export function pickNextPost(posts: BlogPostMeta[], shared: SharedPost[], now = new Date()) {
  const cutoff = new Date(now.getTime() - MAX_AGE_DAYS * 86_400_000).toISOString().slice(0, 10);
  return posts
    .filter((post) => !post.draft && post.instagram && post.date >= cutoff)
    .filter((post) => !isShared(post, shared))
    .sort(
      (a, b) => Number(Boolean(a.source)) - Number(Boolean(b.source)) || b.date.localeCompare(a.date),
    )[0];
}
