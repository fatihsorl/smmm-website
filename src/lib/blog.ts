import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";

/**
 * Blog yazıları `content/blog/*.md` dosyalarında durur.
 * Her dosyanın başında şu alanlar bulunur:
 *
 * ---
 * title: Yazı başlığı
 * description: Google'da ve paylaşımlarda görünen 1-2 cümlelik özet
 * date: 2026-12-09
 * updated: 2026-12-10        (opsiyonel)
 * category: vergi             (blogCategories içindeki anahtarlardan biri)
 * tags: [kdv, beyanname]      (opsiyonel)
 * draft: true                 (true iken yazı canlı sitede görünmez)
 * source: https://...          (opsiyonel, otomatik yazılarda resmi duyurunun adresi)
 * hook: ...                    (opsiyonel, Instagram görselindeki merak uyandıran giriş metni)
 * instagram: false             (opsiyonel, yazı Instagram'da otomatik paylaşılmaz)
 * reshareAfter: 2026-12-15T16:32:00Z  (opsiyonel, gönderi silindiyse yeniden paylaşmak için)
 * ---
 *
 * Dosya adı yazının adresidir: `sahis-mi-limited-mi.md` → /tr/blog/sahis-mi-limited-mi
 */

/** Blog şimdilik yalnızca Türkçe; diğer diller /tr/blog'a yönlenir. */
export const BLOG_LOCALES = ["tr"] as const;

export const blogCategories = {
  vergi: "Vergi",
  sgk: "SGK ve Bordro",
  "sirket-kurulusu": "Şirket Kuruluşu",
  "e-donusum": "e-Dönüşüm",
  "vergi-takvimi": "Vergi Takvimi",
  mevzuat: "Mevzuat Değişiklikleri",
  rehber: "İşletme Rehberi",
} as const;

export type BlogCategory = keyof typeof blogCategories;

export type BlogPostMeta = {
  slug: string;
  title: string;
  description: string;
  date: string;
  updated?: string;
  category: BlogCategory;
  tags: string[];
  draft: boolean;
  source?: string;
  hook?: string;
  /** false ise yazı Instagram'da otomatik paylaşılmaz. */
  instagram: boolean;
  /** Bu andan önceki Instagram paylaşımı yok sayılır, yazı yeniden sıraya girer. */
  reshareAfter?: string;
  readingMinutes: number;
};

export type BlogPost = BlogPostMeta & {
  html: string;
  headings: { id: string; text: string }[];
};

const BLOG_DIR = path.join(process.cwd(), "content", "blog");

/** Taslaklar yalnızca yerelde (npm run dev) görünür. */
const SHOW_DRAFTS = process.env.NODE_ENV === "development";

function parseValue(raw: string): string | boolean | string[] {
  const value = raw.trim();
  if (value === "true") return true;
  if (value === "false") return false;
  if (value.startsWith("[") && value.endsWith("]")) {
    return value
      .slice(1, -1)
      .split(",")
      .map((item) => item.trim().replace(/^["']|["']$/g, ""))
      .filter(Boolean);
  }
  return value.replace(/^["']|["']$/g, "");
}

function parseFrontmatter(source: string) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { data: {} as Record<string, unknown>, body: source };
  }

  const data: Record<string, unknown> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator === -1 || line.trim().startsWith("#")) continue;
    const key = line.slice(0, separator).trim();
    data[key] = parseValue(line.slice(separator + 1));
  }

  return { data, body: match[2] };
}

export function slugifyTr(text: string) {
  return text
    .toLocaleLowerCase("tr")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function readingMinutes(body: string) {
  const words = body.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function readPostFile(slug: string) {
  const filePath = path.join(BLOG_DIR, `${slug}.md`);
  if (!fs.existsSync(filePath)) return null;
  return parsePost(slug, fs.readFileSync(filePath, "utf8"));
}

/** Ham markdown'dan yazı bilgilerini çıkarır. */
export function parsePost(slug: string, source: string) {
  const { data, body } = parseFrontmatter(source);
  const category = String(data.category ?? "rehber");

  const meta: BlogPostMeta = {
    slug,
    title: String(data.title ?? slug),
    description: String(data.description ?? ""),
    date: String(data.date ?? ""),
    updated: data.updated ? String(data.updated) : undefined,
    category: (category in blogCategories ? category : "rehber") as BlogCategory,
    tags: Array.isArray(data.tags) ? data.tags : [],
    draft: data.draft === true,
    source: data.source ? String(data.source) : undefined,
    hook: data.hook ? String(data.hook) : undefined,
    instagram: data.instagram !== false,
    reshareAfter: data.reshareAfter ? String(data.reshareAfter) : undefined,
    readingMinutes: readingMinutes(body),
  };

  return { meta, body };
}

function isVisible(meta: BlogPostMeta) {
  return SHOW_DRAFTS || !meta.draft;
}

export function getAllPosts(): BlogPostMeta[] {
  if (!fs.existsSync(BLOG_DIR)) return [];

  return fs
    .readdirSync(BLOG_DIR)
    .filter((file) => file.endsWith(".md") && !file.startsWith("_"))
    .map((file) => readPostFile(file.replace(/\.md$/, ""))?.meta)
    .filter((meta): meta is BlogPostMeta => Boolean(meta && isVisible(meta)))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function hasPublishedPosts() {
  return getAllPosts().length > 0;
}

export function getPost(slug: string): BlogPost | null {
  const file = readPostFile(slug);
  if (!file || !isVisible(file.meta)) return null;

  const headings: { id: string; text: string }[] = [];
  const renderer = new marked.Renderer();

  renderer.heading = function ({ tokens, depth, text }) {
    const inner = this.parser.parseInline(tokens);
    const id = slugifyTr(text);
    if (depth === 2) headings.push({ id, text });
    return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
  };

  renderer.link = function ({ href, title, tokens }) {
    const inner = this.parser.parseInline(tokens);
    const external = /^https?:\/\//.test(href);
    const titleAttr = title ? ` title="${title}"` : "";
    const rel = external ? ` target="_blank" rel="noopener noreferrer"` : "";
    return `<a href="${href}"${titleAttr}${rel}>${inner}</a>`;
  };

  const html = marked.parse(file.body, {
    renderer,
    async: false,
    gfm: true,
  }) as string;

  return { ...file.meta, html, headings };
}

export function formatPostDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
