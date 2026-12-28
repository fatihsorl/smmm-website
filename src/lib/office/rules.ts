/**
 * Hangi mükellef hangi ay hangi beyannameyi verir? Kuralların tek kaynağı bu dosyadır.
 * Buradaki "ay" beyannamenin VERİLDİĞİ aydır (Şubat listesi = Şubat'ta verilecekler).
 * Değişiklikten sonra çalıştırın: npx jiti scripts/ofis-kural-testi.ts
 */

export const KINDS = ["kdv", "kdv2", "muhtasar", "sgk", "gecici", "gelir", "kurumlar", "defter"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABELS: Record<Kind, string> = {
  kdv: "KDV 1",
  kdv2: "KDV 2",
  muhtasar: "Muhtasar",
  sgk: "SGK",
  gecici: "Geçici vergi",
  gelir: "Gelir vergisi",
  kurumlar: "Kurumlar vergisi",
  defter: "e-Defter beratı",
};

export const CLIENT_TYPES = ["LTD", "AŞ", "ŞAHIS"] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

/** Mükellefin yükümlülükleri; değişince eski aylar bozulmasın diye başlangıç ayıyla saklanır. */
export type Duties = {
  /** Bu bilgilerin geçerli olduğu ilk liste ayı, "2026-12". */
  from: string;
  kdv: boolean;
  kdv2: boolean;
  muhtasar: "aylik" | "uc" | "yok";
  sgk: boolean;
  gecici: boolean;
  defter: boolean;
  /** e-Defter beratını her ay yükler; yoksa üç ayda bir. */
  defterAylik?: boolean;
};

export type Taxpayer = { type: ClientType; duties: Duties[]; endMonth: string | null };

export const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];
const ROMAN = ["I", "II", "III", "IV"];

export const splitMonth = (month: string) => month.split("-").map(Number) as [number, number];

export function addMonths(month: string, count: number) {
  const [year, m] = splitMonth(month);
  const index = year * 12 + m - 1 + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export const monthLabel = (month: string) => {
  const [year, m] = splitMonth(month);
  return `${MONTHS[m - 1]} ${year}`;
};

export const isMonth = (value: unknown): value is string =>
  typeof value === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(value);

/** Beyannamenin takvimde açıldığı aylar; mükellef o beyannameye tabi değilse boş döner. */
export function openMonths(kind: Kind, type: ClientType, duties: Duties): number[] {
  const every = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const person = type === "ŞAHIS";
  switch (kind) {
    case "kdv":
      return duties.kdv ? every : [];
    case "kdv2":
      return duties.kdv2 ? every : [];
    case "sgk":
      return duties.sgk ? every : [];
    case "muhtasar":
      return duties.muhtasar === "aylik" ? every : duties.muhtasar === "uc" ? [1, 4, 7, 10] : [];
    case "gecici":
      return duties.gecici ? [2, 5, 8, 11] : [];
    case "gelir":
      return person ? [3] : [];
    case "kurumlar":
      return person ? [] : [4];
    case "defter":
      if (duties.defter && duties.defterAylik) {
        return every;
      }
      // Üç aylık yükleme. Yılın son dönemi şahısta Nisan'da, şirkette Mayıs'ta yüklenir.
      return duties.defter ? [person ? 4 : 5, 6, 9, 12] : [];
  }
}

export function dutiesAt(taxpayer: Taxpayer, month: string): Duties | null {
  if (taxpayer.endMonth && month > taxpayer.endMonth) {
    return null;
  }
  return taxpayer.duties.filter((item) => item.from <= month).at(-1) ?? null;
}

export function isOpen(taxpayer: Taxpayer, kind: Kind, month: string) {
  const duties = dutiesAt(taxpayer, month);
  return Boolean(duties && openMonths(kind, taxpayer.type, duties).includes(splitMonth(month)[1]));
}

export const quarterMonths = (quarter: number) => MONTHS.slice((quarter - 1) * 3, quarter * 3).join("-");

/** Aylık yüklenen e-Defter beratı dört ay öncesine aittir (Aralık listesi = Ağustos dönemi). */
export const ledgerPeriod = (month: string) => addMonths(month, -4);

/** Verildiği aya göre beyannamenin ait olduğu dönem. */
function periodOf(kind: Kind, quarterly: boolean, month: string) {
  const [year, m] = splitMonth(month);
  if (kind === "gelir" || kind === "kurumlar") {
    return { year: year - 1, quarter: 0, month: 0 };
  }
  if (kind === "defter") {
    return m <= 5 ? { year: year - 1, quarter: 4, month: 0 } : { year, quarter: m / 3 - 1, month: 0 };
  }
  // Geçici vergi, dönem bittikten sonraki ikinci ayda; diğerleri hemen sonraki ayda verilir.
  const [prevYear, prev] = splitMonth(addMonths(month, kind === "gecici" ? -2 : -1));
  return kind === "gecici" || quarterly
    ? { year: prevYear, quarter: Math.ceil(prev / 3), month: 0 }
    : { year: prevYear, quarter: 0, month: prev };
}

const DAYS: Record<Exclude<Kind, "defter">, number> = {
  kdv: 28, kdv2: 25, muhtasar: 26, sgk: 26, gecici: 17, gelir: 31, kurumlar: 30,
};
const HOLIDAYS = ["01-01", "04-23", "05-01", "05-19", "07-15", "08-30", "10-29"];

/** GİB takvimi yayımlanmadan önce kullanılan yasal gün; tatile denk gelirse ilk iş gününe kayar. */
export function legalDeadline(kind: Kind, type: ClientType, month: string, monthlyLedger = false) {
  const person = type === "ŞAHIS";
  const day = kind === "defter" ? (person ? 10 : 14) : DAYS[kind];
  // Aylık yükleyen şirketin Aralık dönemi, Nisan yerine Mayıs'a kadar yüklenir.
  const [year, m] = splitMonth(kind === "defter" && monthlyLedger && !person && month.endsWith("-04") ? addMonths(month, 1) : month);
  return workday(new Date(Date.UTC(year, m - 1, day)));
}

/** SGK primi, ait olduğu ayı izleyen ayın son gününe kadar ödenir. */
export function sgkPaymentDay(period: string) {
  const [year, m] = splitMonth(period);
  return workday(new Date(Date.UTC(year, m + 1, 0)));
}

/** Tatile denk gelen gün ilk iş gününe kayar. */
function workday(date: Date) {
  for (;;) {
    const iso = date.toISOString().slice(0, 10);
    if (date.getUTCDay() % 6 !== 0 && !HOLIDAYS.includes(iso.slice(5))) {
      return iso;
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }
}

/** GİB takvimindeki kaydın anahtarı. SGK, muhtasarla aynı beyannamede verildiği için onun tarihini alır. */
export function officialKey(kind: Kind, type: ClientType, quarterly: boolean, month: string, monthlyLedger = false) {
  const { year, quarter, month: m } = periodOf(kind, kind === "muhtasar" && quarterly, month);
  const group = type === "ŞAHIS" ? "gelir" : "kurum";
  switch (kind) {
    case "gecici":
      return `gecici|${year} ${ROMAN[quarter - 1]}|${group}`;
    case "defter":
      if (monthlyLedger) {
        return `berat|${monthLabel(ledgerPeriod(month))}|${group}`;
      }
      return `defter|${year} ${quarter}|${group}`;
    case "gelir":
    case "kurumlar":
      return `${kind}|${year}`;
    case "muhtasar":
    case "sgk":
      return quarter ? `uc|${quarterMonths(quarter)} ${year}` : `muhtasar|${MONTHS[m - 1]} ${year}`;
    default:
      return `${kind}|${MONTHS[m - 1]} ${year}`;
  }
}

export type CalendarItem = { title: string; description: string; stopdate: string; periodDescription: string };

/** GİB takvim kaydını anahtara çevirir; ofisin takip etmediği türlerde null. */
export function keyOfCalendarItem(item: CalendarItem): string | null {
  const title = item.title.trim();
  const period = item.periodDescription.replace(/\.+/g, ".").replace(/\s*(Dönemi|Yılı)\s*$/, "").trim();
  const quarterly = /^\p{L}+-\p{L}+-\p{L}+ \d{4}$/u.test(period);
  if (/^Katma Değer Vergisinin Beyan/.test(title)) {
    return quarterly ? null : `kdv|${period}`;
  }
  if (/^Katma Değer Vergisi Tevkifatı Beyan/.test(title)) {
    return `kdv2|${period}`;
  }
  if (/^Gelir ve Kurumlar Vergisi Tevkifatlarının Beyan/.test(title)) {
    return `muhtasar|${period}`;
  }
  if (/^Üçer Aylık Tevkifatların Beyan/.test(title)) {
    return `uc|${period}`;
  }
  const advance = /^(Kurum|Gelir) Geçici Vergisi Beyan/.exec(title);
  if (advance) {
    const match = /^(\d{4}) (IV|I{1,3})\b/.exec(period);
    return `gecici|${match ? `${match[1]} ${match[2]}` : period}|${advance[1] === "Kurum" ? "kurum" : "gelir"}`;
  }
  if (/^Yıllık Gelir Vergisi Beyan/.test(title)) {
    return `gelir|${period}`;
  }
  if (/^Kurumlar Vergisi Beyan/.test(title)) {
    return `kurumlar|${period}`;
  }
  if (/^Elektronik Defter Berat/.test(title)) {
    const [name, year] = period.split(" ");
    const group = item.description.includes("Gelir Vergisi Mükellef") ? "gelir" : "kurum";
    if (item.description.trim().startsWith("Aylık Yükleme")) {
      return `berat|${name} ${year}|${group}`;
    }
    if (item.description.trim().startsWith("Geçici Vergi Dönemleri")) {
      return `defter|${year} ${Math.floor(MONTHS.indexOf(name) / 3) + 1}|${group}`;
    }
  }
  return null;
}

/** Süre uzatıldıysa aynı dönemin en geç tarihi geçerlidir. */
export function officialDates(items: CalendarItem[]) {
  const dates: Record<string, string> = {};
  for (const item of items) {
    const key = keyOfCalendarItem(item);
    const date = item.stopdate.slice(0, 10);
    if (key && (!dates[key] || dates[key] < date)) {
      dates[key] = date;
    }
  }
  return dates;
}

const ALL_DUTIES: Duties = {
  from: "2000-01", kdv: true, kdv2: true, muhtasar: "aylik", sgk: true, gecici: true, defter: true,
};

/** Bir ayda kurallara göre açılabilecek bütün beyannamelerin takvim anahtarları. */
export function expectedKeys(month: string, ledgers = true) {
  const m = splitMonth(month)[1];
  const keys = new Map<string, Kind>();
  for (const type of ["LTD", "ŞAHIS"] as const) {
    for (const muhtasar of ["aylik", "uc"] as const) {
      for (const kind of KINDS) {
        if (openMonths(kind, type, { ...ALL_DUTIES, muhtasar }).includes(m)) {
          keys.set(officialKey(kind, type, muhtasar === "uc", month), kind);
        }
      }
    }
    if (ledgers) {
      keys.set(officialKey("defter", type, false, month, true), "defter");
    }
  }
  return keys;
}

/** GİB takviminde olup kurallarımızın hiçbir ayda açmadığı kayıtlar; boş olmalı. */
export function unknownKeys(official: Record<string, string>, around: string) {
  const known = new Set<string>();
  for (let offset = -30; offset <= 24; offset += 1) {
    for (const key of expectedKeys(addMonths(around, offset)).keys()) {
      known.add(key);
    }
  }
  return Object.keys(official).filter((key) => !known.has(key));
}

export type MarkStatus = "onay" | "yok" | "acik";
/** onay: verildi, yok: bu ay verilmeyecek, acik: normalde kapalıyken elle açıldı */
export type Mark = { status: MarkStatus; at: string };
export type Marks = Record<string, Mark>;
export const markKey = (clientId: string, month: string, kind: Kind) => `${clientId}|${month}|${kind}`;

export type Obligation = {
  kind: Kind;
  state: "bekliyor" | "onay" | "yok";
  deadline: string;
  /** Tarih GİB takviminden geldiyse true, yasal güne göre hesaplandıysa false. */
  official: boolean;
  /** Kural dışı, elle açılmış. */
  extra: boolean;
  approvedAt: string | null;
};

export function obligationsOf(
  client: Taxpayer & { id: string },
  month: string,
  marks: Marks,
  official: Record<string, string>,
): Obligation[] {
  const result: Obligation[] = [];
  for (const kind of KINDS) {
    const open = isOpen(client, kind, month);
    const mark = marks[markKey(client.id, month, kind)];
    if (!open && !mark) {
      continue;
    }
    const duties = dutiesAt(client, month);
    const monthlyLedger = duties?.defterAylik === true;
    const date = official[officialKey(kind, client.type, duties?.muhtasar === "uc", month, monthlyLedger)];
    result.push({
      kind,
      state: mark?.status === "onay" ? "onay" : mark?.status === "yok" ? "yok" : "bekliyor",
      deadline: date ?? legalDeadline(kind, client.type, month, monthlyLedger),
      official: Boolean(date),
      extra: !open,
      approvedAt: mark?.status === "onay" ? mark.at : null,
    });
  }
  return result;
}

/** Takip başından verilen aya kadar onaylanmamış bütün beyannameler. */
export function waitingOf<T extends Taxpayer & { id: string }>(clients: T[], lastMonth: string, marks: Marks, official: Record<string, string>) {
  const waiting: Array<{ client: T; month: string; item: Obligation }> = [];
  for (const client of clients) {
    for (let month = client.duties[0].from; month <= lastMonth; month = addMonths(month, 1)) {
      for (const item of obligationsOf(client, month, marks, official)) {
        if (item.state === "bekliyor") {
          waiting.push({ client, month, item });
        }
      }
    }
  }
  return waiting;
}

/** Beyannamenin verilen aydan sonra ilk açılacağı ay. */
export function nextOpening(taxpayers: Taxpayer[], kind: Kind, month: string) {
  for (let offset = 1; offset <= 12; offset += 1) {
    const next = addMonths(month, offset);
    if (taxpayers.some((item) => isOpen(item, kind, next))) {
      return next;
    }
  }
  return null;
}
