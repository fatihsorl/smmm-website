/**
 * Otomatik blog için resmi kaynaklar.
 *
 * Şimdilik yalnızca Gelir İdaresi Başkanlığı (GİB) duyuruları kullanılıyor:
 * gib.gov.tr'nin kendi sayfasının kullandığı liste servisi sunucudan da
 * erişilebiliyor. Resmi Gazete otomatik istekleri reddettiği için eklenmedi.
 */

import { createHash } from "node:crypto";

export type SourceItem = {
  /** Benzersiz ve kalıcı kimlik, dosya adında kullanılır: "gib-19730" */
  key: string;
  sourceName: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  url: string;
  /** HTML'den arındırılmış duyuru metni */
  text: string;
};

const GIB_LIST_URL =
  "https://gib.gov.tr/api/gibportal/duyuru/listPublish?preview=false&page=0&size=10&sortFieldName=startdate&sortType=DESC";

/** GİB duyuru türleri: 1 = Mevzuat, 2 = Sistem / Uygulama */
const GIB_TYPES = [
  { type: 1, path: "mevzuat" },
  { type: 2, path: "sistem-uygulama" },
] as const;

type GibAnnouncement = {
  id: number;
  type: number;
  title: string;
  description: string | null;
  summary: string | null;
  startdate: string;
  slug: string | null;
  url: string | null;
  deleted: boolean;
};

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/**
 * Mevzuat duyurularının kimliği ve gib.gov.tr adresi var. Sistem / Uygulama
 * duyuruları ise dijital.gib.gov.tr'de duruyor ve kimlikleri 0 geliyor; onlar
 * için adresten kısa bir özet (hash) kullanılıyor.
 */
function gibKey(item: GibAnnouncement) {
  if (item.id > 0) return `gib-${item.id}`;
  const hash = createHash("sha1").update(item.url ?? item.title).digest("hex").slice(0, 10);
  return `gib-d${hash}`;
}

function gibUrl(item: GibAnnouncement, path: string) {
  if (item.slug) return `https://gib.gov.tr/duyuru-arsivi/${path}/${item.slug}`;
  return item.url ?? `https://gib.gov.tr/duyuru-arsivi/${path}`;
}

async function fetchGibType(type: number, path: string): Promise<SourceItem[]> {
  const response = await fetch(GIB_LIST_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`GİB duyuru listesi alınamadı (tür ${type}): HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    resultContainer?: { content?: GibAnnouncement[] };
  };

  return (data.resultContainer?.content ?? [])
    .filter((item) => !item.deleted && item.type === type)
    .map((item) => ({
      key: gibKey(item),
      sourceName: "Gelir İdaresi Başkanlığı",
      title: item.title.trim(),
      date: item.startdate.slice(0, 10),
      url: gibUrl(item, path),
      text: htmlToText(item.description || item.summary || ""),
    }))
    // Metni çok kısa olan duyurulardan (yalnızca başlık ya da tek cümle)
    // bilgi uydurmadan yazı çıkmaz; bunlar atlanır.
    .filter((item) => item.text.length >= 300);
}

/** Son `days` gün içindeki duyurular, en yeniden eskiye. */
export async function fetchRecentAnnouncements(days = 4): Promise<SourceItem[]> {
  const results = await Promise.all(
    GIB_TYPES.map(({ type, path }) => fetchGibType(type, path)),
  );

  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return results
    .flat()
    .filter((item) => item.date >= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date));
}
