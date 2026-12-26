/**
 * Ana sayfadaki "yaklaşan tarihler" listesi. Tarihler Gelir İdaresi
 * Başkanlığı'nın kendi vergi takviminden okunur; süre uzatılırsa liste de
 * kendiliğinden güncellenir. Takvime ulaşılamazsa boş liste döner.
 */

const API_URL =
  "https://gib.gov.tr/api/gibportal/vergiTakvimi/specification/listAll?page=0&size=400&sortFieldName=stopdate&sortType=ASC";

export const TAX_CALENDAR_URL = "https://gib.gov.tr/vergi-takvimi";

const WINDOW_DAYS = 60;

type CalendarItem = {
  title: string;
  description: string;
  stopdate: string;
  periodDescription: string;
};

export type Deadline = { date: string; title: string; detail: string };

/** Yalnızca çoğu işletmeyi ilgilendiren yükümlülükler gösterilir. */
const RULES: { match: RegExp; title: string }[] = [
  { match: /^Katma Değer Vergisinin Beyan/, title: "KDV beyannamesi ve ödemesi" },
  { match: /^Gelir ve Kurumlar Vergisi Tevkifatlarının/, title: "Muhtasar ve prim hizmet beyannamesi" },
  { match: /^Kurum Geçici Vergisi/, title: "Kurum geçici vergisi" },
  { match: /^Gelir Geçici Vergisi/, title: "Gelir geçici vergisi" },
  { match: /^Yıllık Gelir Vergisi Beyan/, title: "Yıllık gelir vergisi beyannamesi" },
  { match: /^Kurumlar Vergisi Beyan/, title: "Kurumlar vergisi beyannamesi" },
  { match: /^Motorlu Taşıtlar Vergisi Taksit/, title: "Motorlu taşıtlar vergisi taksiti" },
  { match: /^Emlak Vergisinin Taksit/, title: "Emlak vergisi taksiti" },
  { match: /^Elektronik Defter Beratları/, title: "e-Defter beratlarının yüklenmesi" },
];

export function isoDay(date: Date) {
  return date.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
}

/** e-Defter için aynı ayda mükellef türüne göre ayrı son günler vardır. */
function detailOf(item: CalendarItem) {
  const period = item.periodDescription.replace("Dönemi", "dönemi");
  if (!item.title.startsWith("Elektronik Defter")) return period;
  const who = item.description.includes("Gelir Vergisi Mükellef")
    ? "gelir vergisi mükellefleri"
    : "diğer mükellefler";
  const how = item.description.startsWith("Aylık") ? "aylık yükleme" : "üç aylık yükleme";
  return `${period}, ${who} (${how})`;
}

export function toDeadlines(items: CalendarItem[], today: string, limit: number): Deadline[] {
  const seen = new Set<string>();
  const result: Deadline[] = [];
  for (const item of [...items].sort((a, b) => a.stopdate.localeCompare(b.stopdate))) {
    const date = item.stopdate.slice(0, 10);
    const rule = RULES.find(({ match }) => match.test(item.title.trim()));
    if (!rule || date < today) continue;
    const deadline = { date, title: rule.title, detail: detailOf(item) };
    const key = Object.values(deadline).join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(deadline);
  }
  return result.slice(0, limit);
}

/** GİB takvimindeki kayıtlar; tarihler "2026-12-28" biçiminde ve uçlar dahildir. */
export async function fetchTaxCalendar(from: string, to: string, size = 400): Promise<CalendarItem[]> {
  const dayBefore = isoDay(new Date(Date.parse(`${from}T12:00:00Z`) - 86_400_000));
  const filter = (value: string, operation: string) => ({
    column: "stopdate",
    value,
    joinTable: "subject",
    operation,
    formatDate: true,
    formatBoolean: false,
  });
  const response = await fetch(API_URL.replace("size=400", `size=${size}`), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      globalOperator: "AND",
      searchRequestListDTOS: [
        filter(`${dayBefore}T00:00:00`, "GREATER_THAN"),
        filter(`${to}T23:59:59`, "LESS_THAN"),
      ],
    }),
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 21_600 },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = (await response.json()) as { resultContainer?: CalendarItem[] };
  if (!Array.isArray(data.resultContainer)) throw new Error("Beklenmeyen yanıt");
  return data.resultContainer;
}

export async function getUpcomingDeadlines(limit = 5): Promise<Deadline[]> {
  const now = new Date();
  const today = isoDay(now);
  try {
    const to = isoDay(new Date(now.getTime() + WINDOW_DAYS * 86_400_000));
    return toDeadlines(await fetchTaxCalendar(today, to), today, limit);
  } catch (error) {
    console.error("[vergi-takvimi]", error instanceof Error ? error.message : error);
    return [];
  }
}
