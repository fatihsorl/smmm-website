import { formatDate } from "../masraf-store";
import type { MailText } from "@/lib/office/cari";
import { addMonths, dutiesAt, legalDeadline, MONTHS, officialKey, quarterMonths, sgkPaymentDay, splitMonth } from "./rules";
import type { OfficeClient } from "@/lib/office/types";

/** Mükellefe gönderilen tahakkuk dosyası. Dosyanın kendisi saklanmaz; digest aynı dosyanın yeniden gittiğini anlamak içindir. */
export type Slip = { clientId: string; digest: string; name: string; month: string; status: "gonderiliyor" | "gonderildi" | "hata"; at: string };
/** Hangi hazır mailin gideceği; tahakkuktaki vergi kodundan bulunur. */
export const SLIP_KINDS = ["muhtasar", "kdv", "gecici", "genel"] as const;
export type SlipKind = (typeof SLIP_KINDS)[number];
export const SLIP_LABELS: Record<SlipKind, string> = { muhtasar: "Muhtasar ve SGK maili", kdv: "KDV maili", gecici: "Geçici vergi maili", genel: "Diğer tahakkuk maili" };
export type SlipTemplates = Record<SlipKind, MailText>;
export type SlipData = { templates: SlipTemplates; slips: Slip[]; mailReady: boolean; sender: string;
  /** Demoda denemek için örnek dosya eklenebilir. */
  demo?: boolean };

export const DEFAULT_SLIPS: SlipTemplates = {
  muhtasar: {
    subject: "{dönem} Dönemi SGK ve Muhtasar Ödemeleri hk.",
    body: [
      "{hitap} merhaba,",
      "",
      "{yıl} yılı {ay} dönemine ait SGK ve Muhtasar ödeme bilgileri ile ücret bordrosu ve ücret pusulası ekte bilgilerinize sunulmuştur.",
      "",
      "Ücret bordrosu ve ücret pusulasının ilgili çalışanlara imzalatılarak personel özlük dosyalarında muhafaza edilmesini rica ederiz.",
      "",
      "Ödeme Takvimi",
      "• Muhtasar Beyanname Vergisi: Son ödeme tarihi {muhtasar tarihi}",
      "• SGK Prim Ödemesi: Son ödeme tarihi {sgk tarihi}",
      "",
      "Ödemelerin belirtilen yasal süreler içerisinde tamamlanmasını rica ederiz.",
      "",
      "İyi çalışmalar dileriz.",
    ].join("\n"),
  },
  kdv: {
    subject: "{dönem} Dönemi KDV Ödemesi hk.",
    body: [
      "{hitap} merhaba,",
      "",
      "{yıl} yılı {ay} dönemine ilişkin Katma Değer Vergisi (KDV) beyannamesi kapsamında tahakkuk eden vergiye ait ödeme bilgileri ekte tarafınıza sunulmuştur.",
      "",
      "Ödeme Takvimi",
      "• KDV Beyanname Vergisi: Son ödeme tarihi {kdv tarihi}",
      "",
      "Herhangi bir gecikme faizi veya cezai durumla karşılaşılmaması adına, ödemenin belirtilen yasal süre içerisinde gerçekleştirilmesini önemle rica ederiz.",
      "",
      "Bilgilerinize sunarız.",
    ].join("\n"),
  },
  gecici: {
    subject: "{yıl} Yılı {geçici dönem} Geçici Vergi Ödemesi hk.",
    body: [
      "{hitap} merhaba,",
      "",
      "{yıl} yılı {geçici dönem} Geçici Vergi beyannamesi kapsamında tahakkuk eden vergiye ait ödeme bilgileri ekte tarafınıza sunulmuştur.",
      "",
      "Ödeme Takvimi",
      "• Geçici Vergi: Son ödeme tarihi {geçici vergi tarihi}",
      "",
      "Herhangi bir gecikme faizi veya cezai durumla karşılaşılmaması adına, ödemenin belirtilen yasal süre içerisinde gerçekleştirilmesini önemle rica ederiz.",
      "",
      "Bilgilerinize sunarız.",
    ].join("\n"),
  },
  genel: {
    subject: "{dönem} tahakkuk fişleriniz",
    body: [
      "Sayın {unvan},",
      "",
      "{dönem} dönemine ait beyannameleriniz verildi. Tahakkuk fişleriniz ektedir.",
      "",
      "Ödemenizi fişte yazan son ödeme gününe kadar yapmanızı rica ederiz.",
    ].join("\n"),
  },
};

/** Son ödeme günleri. */
export type SlipDates = { muhtasar: string; sgk: string; kdv: string; gecici: string };

/** Seçilen aya kadar biten son üç aylık dönemin son ayı; geçici vergi bu döneme aittir. */
const quarterEnd = (period: string) => addMonths(period, -(splitMonth(period)[1] % 3));

/** GİB takvimindeki gün, takvim yoksa yasal gün; hafta sonuna denk gelirse ilk iş günü. */
export function slipDates(period: string, official: Record<string, string>): SlipDates {
  const day = (kind: "kdv" | "muhtasar" | "gecici", month = addMonths(period, 1)) => official[officialKey(kind, "LTD", false, month)] ?? legalDeadline(kind, "LTD", month);
  return { kdv: day("kdv"), muhtasar: day("muhtasar"), sgk: sgkPaymentDay(period), gecici: day("gecici", addMonths(quarterEnd(period), 2)) };
}

/** Tahakkukta STPJ varsa muhtasar, 0015 KDV varsa KDV, 0032 GGV ya da 0033 KGV varsa geçici vergi. Hiçbiri yoksa ya da birden çoğu varsa boş. */
export function kindInSlip(text: string): SlipKind | "" {
  // Kod tek başına bir tutar ya da numara parçası olabilir; yanında vergi adı da aranır.
  const code = (value: string) => new RegExp(`(?<![\\d.,/])${value}(?![\\d.,/])`).test(text);
  const word = (value: string) => new RegExp(`(?<!\\p{L})${value}(?!\\p{L})`, "u").test(text);
  const found: SlipKind[] = [];
  if (word("STPJ")) {
    found.push("muhtasar");
  }
  if (code("0015") && word("KDV")) {
    found.push("kdv");
  }
  if ((code("0032") && word("GGV")) || (code("0033") && word("KGV"))) {
    found.push("gecici");
  }
  return found.length === 1 ? found[0] : "";
}

/** Bir mailde en çok bu kadar dosya; sunucu daha büyük isteği kabul etmez. */
export const MAX_SLIPS = 10;
export const MAX_SLIP_BYTES = 4_000_000;
/** Bordro gibi ekler Excel ya da Word de olabilir. */
export const SLIP_FILES = /\.(pdf|xlsx?|docx?)$/i;

const PLACES = /\{([^{}]*)\}/g;
const placeOf = (name: string) => name.trim().toLocaleLowerCase("tr");

const PLACE_NAMES = ["unvan", "hitap", "dönem", "yıl", "ay", "muhtasar tarihi", "sgk tarihi", "kdv tarihi", "geçici dönem", "geçici vergi tarihi"];

/** Kaydedilemeyecek metnin nedeni; sorun yoksa boş. */
export function slipProblem({ subject, body }: MailText) {
  if (!subject.trim() || !body.trim()) {
    return "Konu ve mail metni boş kalamaz.";
  }
  const wrong = [...`${subject}\n${body}`.matchAll(PLACES)].find(([, name]) => !PLACE_NAMES.includes(placeOf(name)));
  return wrong ? `${wrong[0]} tanınmıyor, metinden çıkarın.` : "";
}

/** Hazır metindeki yerlerin bu mükellefteki karşılığı. */
export function slipValues(client: Pick<OfficeClient, "name" | "fullName" | "greeting" | "type" | "duties" | "endMonth">, kind: SlipKind, period: string, dates: SlipDates): Record<string, string> {
  const name = client.fullName || client.name;
  // Geçici vergi mailindeki yıl ve dönem, seçilen aya kadar biten son üç aylık dönemdir.
  const [year, month] = splitMonth(kind === "gecici" ? quarterEnd(period) : period);
  // Muhtasarı üç ayda bir veren mükellefte dönem "Ekim-Kasım-Aralık" olur.
  const quarterly = kind === "muhtasar" && month % 3 === 0 && dutiesAt(client, addMonths(period, 1))?.muhtasar === "uc";
  const label = quarterly ? quarterMonths(month / 3) : MONTHS[month - 1];
  return {
    unvan: name,
    hitap: client.greeting || (client.type === "ŞAHIS" ? `Sayın ${name}` : "Sayın Yetkili"),
    "dönem": `${label} ${year}`, "yıl": String(year), ay: label,
    "muhtasar tarihi": formatDate(dates.muhtasar), "sgk tarihi": formatDate(dates.sgk), "kdv tarihi": formatDate(dates.kdv),
    "geçici dönem": `${Math.ceil(month / 3)}. Dönem`, "geçici vergi tarihi": formatDate(dates.gecici),
  };
}

export function slipMail(template: MailText, values: Record<string, string>): MailText {
  const fill = (text: string) => text.replace(PLACES, (whole, name: string) => values[placeOf(name)] ?? whole);
  return { subject: fill(template.subject).replace(/\s+/g, " ").trim(), body: fill(template.body).trim() };
}

/**
 * Tahakkukta vergi ya da TC kimlik numarası geçen mükellefler. Birden çok çıkarsa hangisi olduğuna kullanıcı karar verir;
 * yanlış kişiye tahakkuk gitmesin diye ada bakarak tahmin yapılmaz.
 */
export function clientsInSlip<T extends Pick<OfficeClient, "taxNo" | "tckn">>(text: string, clients: T[]): T[] {
  // PDF'te rakamlar tek tek ya da boşlukla yazılmış olabilir.
  const has = (id: string) => /^\d{10,11}$/.test(id) && new RegExp(`(?<!\\d)${[...id].join("[ \\t]?")}(?!\\d)`).test(text);
  return clients.filter((client) => has(client.taxNo) || has(client.tckn));
}

/** Sunucudaki kayıtla aynı parmak izi. */
export async function digestOf(file: File) {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Denemelik tek sayfalık PDF; yalnızca Türkçe harfsiz yazı içerir. */
export function samplePdf(name: string, lines: string[]) {
  const text = lines.map((line) => `(${line.replace(/[()\\]/g, "")}) Tj T*`).join(" ");
  const stream = `BT /F1 14 Tf 60 760 Td 22 TL ${text} ET`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const at = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const start = body.length;
  body += `xref\n0 6\n0000000000 65535 f \n${offsets.join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
  return new File([body], name, { type: "application/pdf" });
}
