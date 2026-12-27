import type { MailText } from "@/lib/office/cari";
import { monthLabel } from "./rules";
import type { OfficeClient } from "@/lib/office/types";

/** Mükellefe gönderilen tahakkuk dosyası. Dosyanın kendisi saklanmaz; digest aynı dosyanın yeniden gittiğini anlamak içindir. */
export type Slip = { clientId: string; digest: string; name: string; month: string; status: "gonderiliyor" | "gonderildi" | "hata"; at: string };
/** copy: her mailin gizli bir kopyası ofise de gelsin mi? */
export type SlipTemplate = MailText & { copy: boolean };
export type SlipData = { template: SlipTemplate; slips: Slip[]; mailReady: boolean; sender: string;
  /** Demoda denemek için örnek dosya eklenebilir. */
  demo?: boolean };

export const DEFAULT_SLIP: SlipTemplate = {
  subject: "{dönem} tahakkuk fişleriniz",
  body: [
    "Sayın {unvan},",
    "",
    "{dönem} dönemine ait beyannameleriniz verildi. Tahakkuk fişleriniz ektedir.",
    "",
    "Ödemenizi fişte yazan son ödeme gününe kadar yapmanızı rica ederiz.",
  ].join("\n"),
  copy: true,
};

/** Bir mailde en çok bu kadar dosya; sunucu daha büyük isteği kabul etmez. */
export const MAX_SLIPS = 10;
export const MAX_SLIP_BYTES = 4_000_000;

const PLACES = /\{([^{}]*)\}/g;
const placeOf = (name: string) => name.trim().toLocaleLowerCase("tr");

/** Kaydedilemeyecek metnin nedeni; sorun yoksa boş. */
export function slipProblem({ subject, body }: MailText) {
  if (!subject.trim() || !body.trim()) {
    return "Konu ve mail metni boş kalamaz.";
  }
  const wrong = [...`${subject}\n${body}`.matchAll(PLACES)].find(([, name]) => !["unvan", "dönem"].includes(placeOf(name)));
  return wrong ? `${wrong[0]} tanınmıyor. Yalnızca {unvan} ve {dönem} kullanılabilir.` : "";
}

export function slipMail(client: Pick<OfficeClient, "name" | "fullName">, month: string, template: MailText): MailText {
  const values: Record<string, string> = { unvan: client.fullName || client.name, "dönem": monthLabel(month) };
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
