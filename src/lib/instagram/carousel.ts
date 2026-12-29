import fs from "node:fs";
import path from "node:path";

/**
 * Kaydırmalı Instagram gönderileri: content/instagram/<ad>.json
 *
 * date:     paylaşılacağı ilk gün; aynı güne iki gönderi yazılır (10.00 ve 16.00)
 * until:    (opsiyonel) bu günden sonra paylaşılmaz, güncelliğini yitiren konular için
 * approved: bilgiler resmî kaynaktan kontrol edilince true yapılır; false olan paylaşılmaz
 * caption:  gönderi metni; ilk satırı her gönderide farklı olmalı (tekrarı bu satır önler)
 * slides:   ilki kapak, toplam 2-10 görsel
 */

export interface CarouselSlide {
  title: string;
  /** Çok büyük yazılan sayı, ör. "%70" */
  big?: string;
  text?: string;
  list?: { title: string; text?: string }[];
  /** Yan yana iki kutu; vurgulu olan öne çıkar. */
  compare?: { label: string; title?: string; lines: string[]; strong?: boolean }[];
  note?: string;
}

export interface Carousel {
  slug: string;
  date: string;
  until?: string;
  approved: boolean;
  caption: string;
  slides: CarouselSlide[];
}

/** Planlanan günü bundan fazla geçen gönderi artık paylaşılmaz. */
export const CAROUSEL_MAX_AGE_DAYS = 14;
/** Instagram'a iletilemeyen gönderi en fazla bu kadar denenir. */
const MAX_ATTEMPTS = 3;
const MAX_CAPTION = 2200;

const DIRECTORY = path.join(process.cwd(), "content", "instagram");

export function parseCarousel(slug: string, json: string): Carousel {
  const data = JSON.parse(json) as Omit<Carousel, "slug">;
  const fail = (reason: string) => new Error(`content/instagram/${slug}.json: ${reason}`);
  const isDay = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!isDay(data.date)) throw fail("date YYYY-AA-GG olmalı");
  if (data.until !== undefined && !isDay(data.until)) throw fail("until YYYY-AA-GG olmalı");
  if (typeof data.caption !== "string" || !data.caption.trim()) throw fail("caption boş");
  if (data.caption.length > MAX_CAPTION) throw fail(`caption ${MAX_CAPTION} karakteri aşıyor`);
  if (!Array.isArray(data.slides) || data.slides.length < 2 || data.slides.length > 10) {
    throw fail("2-10 görsel olmalı");
  }
  if (data.slides.some((slide) => !slide.title?.trim())) throw fail("her görselin başlığı olmalı");
  // Yalnızca açıkça true yazılan onaylı sayılır.
  return { ...data, slug, approved: data.approved === true };
}

/** Bozuk bir dosya diğer gönderileri durdurmaz. */
export function getCarousels(): Carousel[] {
  if (!fs.existsSync(DIRECTORY)) return [];
  return fs
    .readdirSync(DIRECTORY)
    .filter((file) => file.endsWith(".json"))
    .flatMap((file) => {
      try {
        return [parseCarousel(file.slice(0, -5), fs.readFileSync(path.join(DIRECTORY, file), "utf8"))];
      } catch (error) {
        console.error("[instagram]", error instanceof Error ? error.message : error);
        return [];
      }
    })
    // Aynı günün süreli gönderisi sabah çıkar.
    .sort((a, b) => a.date.localeCompare(b.date) || Number(Boolean(b.until)) - Number(Boolean(a.until)));
}

const firstLine = (text: string) => text.trim().split("\n")[0].trim();

export function turkeyDay(date = new Date()) {
  return date.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
}

/** Şu anki çalışmanın paylaşım saati: öğlene kadar 10.00, sonra 16.00 (Türkiye). */
export function shareSlot(now = new Date()) {
  const hour = Number(now.toLocaleTimeString("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hourCycle: "h23" }));
  return new Date(`${turkeyDay(now)}T${hour < 13 ? "10" : "16"}:00:00+03:00`);
}

/** Bu saatin gönderisi zaten kurulmuş ya da çıkmış mı? Görev iki kez çalışırsa ikinci gönderi çıkmaz. */
export function slotTaken(
  carousels: Carousel[],
  deliveries: { text: string; status: string; dueAt: string | null }[],
  slot: Date,
) {
  const ours = new Set(carousels.map(({ caption }) => firstLine(caption)));
  return deliveries.some(
    ({ text, status, dueAt }) =>
      status !== "error" &&
      dueAt !== null &&
      ours.has(firstLine(text)) &&
      shareSlot(new Date(dueAt)).getTime() === slot.getTime(),
  );
}

/** Günü gelmiş, onaylı ve paylaşılmamış ilk gönderi. */
export function pickCarousel(
  carousels: Carousel[],
  deliveries: { text: string; status: string }[],
  today = turkeyDay(),
): Carousel | undefined {
  const oldest = new Date(Date.parse(today) - CAROUSEL_MAX_AGE_DAYS * 86_400_000).toISOString().slice(0, 10);
  return carousels.find((item) => {
    if (!item.approved || item.date > today || item.date < oldest) return false;
    if (item.until && item.until < today) return false;
    const earlier = deliveries.filter(({ text }) => firstLine(text) === firstLine(item.caption));
    return earlier.length < MAX_ATTEMPTS && earlier.every(({ status }) => status === "error");
  });
}

/** Görme engelliler için görselin üzerindeki yazı. */
export function slideAltText(slide: CarouselSlide) {
  return [
    slide.title,
    slide.big,
    slide.text,
    ...(slide.list ?? []).flatMap((item) => [item.title, item.text]),
    ...(slide.compare ?? []).flatMap((box) => [box.label, box.title, box.lines.join(", ")]),
    slide.note,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 1000);
}
