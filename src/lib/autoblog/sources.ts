/**
 * Otomatik blog için resmi kaynaklar.
 *
 * - Gelir İdaresi Başkanlığı (GİB): gib.gov.tr'nin kendi sayfasının kullandığı
 *   liste servisi sunucudan da erişilebiliyor.
 * - Sosyal Güvenlik Kurumu (SGK): Sigorta Primleri Genel Müdürlüğü duyuruları
 *   (işverenleri ilgilendiren prim, bildirge, süre uzatımı gibi konular).
 *   Yalnızca PDF olarak yayımlanan duyurular kısa metin filtresine takılır.
 *
 * Resmi Gazete otomatik istekleri reddettiği için eklenmedi; vergiyle ilgili
 * Resmi Gazete yayımları zaten GİB'in mevzuat duyurularında yer alıyor.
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
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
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
    }));
}

const SGK_BASE = "https://www.sgk.gov.tr";
const SGK_LIST_URL = `${SGK_BASE}/duyuru/index/SIGORTA-PRIMLERI-GENEL-MUDURLUGU-2026-04-09-02-52-13`;
const SGK_HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; soraldanismanlik.com blog)" };

async function fetchSgkHtml(url: string) {
  const response = await fetch(url, {
    headers: SGK_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`SGK sayfası alınamadı: HTTP ${response.status} ${url}`);
  return response.text();
}

/** SGK duyuru adresleri yayım zamanıyla biter: ...-2026-12-03-03-58-20 */
function sgkDateFromPath(path: string) {
  const match = path.match(/(\d{4}-\d{2}-\d{2})-\d{2}-\d{2}-\d{2}$/);
  return match ? match[1] : null;
}

async function fetchSgk(cutoff: string): Promise<SourceItem[]> {
  const listHtml = await fetchSgkHtml(SGK_LIST_URL);
  const paths = [
    ...new Set(listHtml.match(/\/duyuru\/detay\/[^"'\s<>]+/g) ?? []),
  ].filter((path) => (sgkDateFromPath(path) ?? "") >= cutoff);

  const items = await Promise.all(
    paths.slice(0, 5).map(async (path): Promise<SourceItem | null> => {
      const html = await fetchSgkHtml(SGK_BASE + path);
      const title = htmlToText(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "");
      const body = html.match(
        /<hr class="border-gray-300 mb-8">([\s\S]*?)(?:<!--\s*GLightbox|<!--\s*Dosyalar)/i,
      )?.[1];
      if (!title || !body) return null;
      const hash = createHash("sha1").update(path).digest("hex").slice(0, 10);
      return {
        key: `sgk-${hash}`,
        sourceName: "Sosyal Güvenlik Kurumu",
        title,
        date: sgkDateFromPath(path)!,
        url: SGK_BASE + path,
        text: htmlToText(body),
      };
    }),
  );
  return items.filter((item): item is SourceItem => item !== null);
}

/**
 * Son `days` gün içindeki duyurular, en yeniden eskiye. Bir kaynak hata
 * verirse diğerleriyle devam edilir; hepsi hata verirse hata fırlatılır.
 */
export async function fetchRecentAnnouncements(days = 4): Promise<SourceItem[]> {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const results = await Promise.allSettled([
    ...GIB_TYPES.map(({ type, path }) => fetchGibType(type, path)),
    fetchSgk(cutoff),
  ]);

  const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  failures.forEach((failure) => console.error("[autoblog] kaynak hatası:", failure.reason));
  if (failures.length === results.length) {
    throw new Error("Hiçbir kaynağa ulaşılamadı");
  }

  return results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((item) => item.date >= cutoff)
    // Metni çok kısa olan duyurulardan (yalnızca başlık, tek cümle ya da
    // içeriği PDF'te olanlar) bilgi uydurmadan yazı çıkmaz; bunlar atlanır.
    .filter((item) => item.text.length >= 300)
    .sort((a, b) => b.date.localeCompare(a.date));
}
