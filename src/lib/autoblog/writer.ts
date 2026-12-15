import { generateText } from "ai";
import { slugifyTr } from "@/lib/blog";
import type { SourceItem } from "./sources";

/**
 * Kullanılan model. AI Gateway üzerinden çağrılır; ücretsiz krediyle
 * kullanılabilen bir model seçildi. Değiştirmek için yalnızca bu satır yeter.
 */
export const AUTOBLOG_MODEL = "google/gemini-2.5-flash-lite";

const SYSTEM_PROMPT = `Sen bir mali müşavirlik bürosunun web sitesi için resmi duyuruları sade Türkçe ile özetleyen bir editörsün.

Kurallar:
- Yalnızca sana verilen duyuru metnindeki bilgileri kullan. Metinde olmayan hiçbir bilgi, rakam, oran, tarih, kanun numarası ekleme. Tahmin yürütme, yorum yapma, tavsiye verme.
- Metindeki rakamları, tarihleri ve kanun numaralarını aynen, değiştirmeden aktar.
- Reklam yasağı var: büroyu övme, "en iyi", "uzman", "güvenilir", "hemen arayın", "bize ulaşın", fiyat, indirim gibi ifadeler kullanma. Okuru büroya yönlendirme.
- Bağlantı, HTML etiketi, resim ekleme.
- Dolgu cümlesi yazma: "önemli bir gelişme yaşandı", "bilgi sahibi olunması önemlidir", "yakından takip edilmelidir" gibi bilgi taşımayan cümleler kullanma. Her cümle duyurudan somut bir bilgi aktarsın.
- Kaynak kısaysa yazı da kısa olsun; uzatmak için tekrar etme. Kaynakta olmayan bir ayrıntının (ör. oranlar, ülkeler) eksik olduğunu belirtmen gerekirse "ayrıntılar kararın tam metninde yer alıyor" de.
- Başlık, belgenin numarasını değil konusunu anlatsın. Örnek: "12107 Sayılı Cumhurbaşkanı Kararı Yayımlandı" yerine "Vergi kesintisi yapılacak ülkeler ve oranlar belirlendi (12107 sayılı Karar)".
- Duyuru işletmeleri ya da mükellefleri ilgilendirmiyorsa (personel alımı, sınav, ziyaret, tören, iç işleyiş gibi) yazı yazma, skip: true döndür.

Yanıtın yalnızca şu biçimde tek bir JSON nesnesi olsun, başka hiçbir şey yazma:
{
  "skip": false,
  "title": "Okurun anlayacağı, 90 karakteri geçmeyen başlık",
  "description": "Google'da görünecek 1-2 cümlelik özet, en fazla 160 karakter",
  "hook": "Instagram görseli için 2-3 cümlelik, 180-280 karakterlik merak uyandıran giriş. Konunun neden önemli olduğunu ve kimleri ilgilendirdiğini anlat; bir soruyla ya da merak uyandıran bir cümleyle bitir. 'Ayrıntılar yazıda' gibi bir ifade ekleme, görselde zaten yazıyor. Yalnızca duyurudaki bilgileri kullan. Abartı, korkutma, 'şok', 'kaçırmayın', 'son dakika' gibi ifadeler kullanma.",
  "instagram": "Konu farklı sektörlerden birçok işletmeyi ya da mükellefi ilgilendiriyorsa true; tek bir sektörü ya da ürünü ilgilendiriyorsa (ör. taksi, bira) ya da duyuruda somut bilgi azsa false",
  "tags": ["2-4 kısa etiket"],
  "body": "Markdown yazı. Kaynağın uzunluğuna göre 50-400 kelime. Önce 1-2 paragrafta duyurunun ne olduğunu anlat, sonra '## ' ile başlayan 1-3 ara başlık kullanabilirsin (ör. 'Kimleri ilgilendiriyor?', 'Önemli tarihler'). Madde işaretleri kullanabilirsin."
}`;

export type GeneratedPost = {
  slug: string;
  title: string;
  markdown: string;
};

export type GenerateResult =
  | { ok: true; post: GeneratedPost }
  | { ok: false; reason: string };

type ModelOutput = {
  skip?: boolean;
  title?: string;
  description?: string;
  hook?: string;
  instagram?: boolean | string;
  tags?: string[];
  body?: string;
};

/** Kaynakta yer almadığı sürece yazıda bulunmasına izin verilmeyen ifadeler. */
const BANNED_PHRASES = [
  "en iyi",
  "en uygun",
  "hemen ara",
  "bizi ara",
  "bize ulaş",
  "bizimle iletişim",
  "iletişime geç",
  "uzman ekib",
  "güvenilir",
  "garanti",
  "fiyat",
  "ücretsiz",
  "indirim",
  "kampanya",
  "kaçırma",
  "şok",
  "son dakika",
  "soral",
];

function parseModelJson(raw: string): ModelOutput | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1)) as ModelOutput;
  } catch {
    return null;
  }
}

/** Tek satırlık frontmatter değeri: satır sonu, köşeli parantez ve tırnak sorunlarını önler. */
function oneLine(value: string, max: number) {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\[\]"'\s]+|["'\s]+$/g, "")
    .slice(0, max)
    .trim();
}

/**
 * Modelin yazdığı markdown'ı güvenli hâle getirir: HTML ve bağlantılar
 * çıkarılır, çünkü marked ham HTML'i olduğu gibi sayfaya basar.
 */
function sanitizeMarkdown(body: string) {
  return body
    .replace(/\r\n/g, "\n")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/</g, "&lt;")
    .replace(/^#\s/gm, "## ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function numbersIn(text: string) {
  return (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,]/g, ""));
}

/**
 * Yazıdaki her sayı kaynakta da geçmeli; yasaklı ifadeler kaynakta yoksa
 * yazıda da olmamalı. Aksi hâlde yazı yayınlanmaz.
 */
export function validatePost(output: string, source: string): string | null {
  const sourceNumbers = new Set(numbersIn(source));
  const sourceDigits = source.replace(/[.,\s]/g, "");
  const unknown = numbersIn(output).filter(
    (n) => !sourceNumbers.has(n) && !sourceDigits.includes(n),
  );
  if (unknown.length > 0) {
    return `Kaynakta bulunmayan sayılar: ${[...new Set(unknown)].join(", ")}`;
  }

  const lowerOutput = output.toLocaleLowerCase("tr");
  const lowerSource = source.toLocaleLowerCase("tr");
  const banned = BANNED_PHRASES.filter(
    (phrase) => lowerOutput.includes(phrase) && !lowerSource.includes(phrase),
  );
  if (banned.length > 0) {
    return `Yasaklı ifadeler: ${banned.join(", ")}`;
  }

  return null;
}

export async function writePostFromSource(item: SourceItem): Promise<GenerateResult> {
  const sourceText = item.text.slice(0, 12_000);

  const { text } = await generateText({
    model: AUTOBLOG_MODEL,
    system: SYSTEM_PROMPT,
    prompt: `Kaynak: ${item.sourceName}\nDuyuru tarihi: ${item.date}\nDuyuru başlığı: ${item.title}\n\nDuyuru metni:\n${sourceText}`,
    temperature: 0.2,
    maxOutputTokens: 2_000,
  });

  const parsed = parseModelJson(text);
  if (!parsed) return { ok: false, reason: "Model geçerli JSON döndürmedi" };
  if (parsed.skip) return { ok: false, reason: "Model duyuruyu ilgisiz buldu" };

  const title = oneLine(parsed.title ?? "", 110);
  const description = oneLine(parsed.description ?? "", 200);
  const hook = oneLine(parsed.hook ?? "", 320);
  const body = sanitizeMarkdown(parsed.body ?? "");
  const tags = (Array.isArray(parsed.tags) ? parsed.tags : [])
    .map((tag) => oneLine(String(tag), 30).replace(/,/g, " "))
    .filter(Boolean)
    .slice(0, 4);

  if (!title || !description) return { ok: false, reason: "Başlık ya da özet boş" };
  const words = body.split(/\s+/).filter(Boolean).length;
  if (words < 40 || words > 700) {
    return { ok: false, reason: `Yazı uzunluğu uygun değil (${words} kelime)` };
  }

  // Duyurunun kendi başlığı ve tarihi de kaynak sayılır.
  const fullSource = `${item.title}\n${item.date}\n${sourceText}`;
  const problem = validatePost(`${title}\n${description}\n${hook}\n${tags.join(" ")}\n${body}`, fullSource);
  if (problem) return { ok: false, reason: problem };

  const [year, month, day] = item.date.split("-");
  const slug = `${item.key}-${slugifyTr(title).slice(0, 60).replace(/-+$/, "")}`;

  const markdown = [
    "---",
    `title: ${title}`,
    `description: ${description}`,
    ...(hook ? [`hook: ${hook}`] : []),
    `date: ${item.date}`,
    "category: mevzuat",
    `tags: [${tags.join(", ")}]`,
    "draft: false",
    ...(String(parsed.instagram) === "true" ? [] : ["instagram: false"]),
    `source: ${item.url}`,
    "---",
    "",
    body,
    "",
    "---",
    "",
    `**Kaynak:** [${item.sourceName}, ${day}.${month}.${year} tarihli duyuru](${item.url})`,
    "",
    "Bu yazı resmi duyurunun bir özetidir. Bağlayıcı olan, duyurunun ve ilgili mevzuatın kendisidir.",
    "",
  ].join("\n");

  return { ok: true, post: { slug, title, markdown } };
}
