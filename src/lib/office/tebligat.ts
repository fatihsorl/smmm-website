import type { OfficeClient } from "@/lib/office/types";

export type TebligatMail = { uid: number; from: string; subject: string; text: string; at: string };
/** client boşsa e-postada hangi mükellef olduğu anlaşılamamıştır. */
export type TebligatNotice = { id: string; at: string; client: { id: string; name: string } | null };

const fold = (value: string) => value.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const GIB = /(^|[@.\s<("'/])gib\.gov\.tr\b/i;

/** GİB'den gelen ya da GİB bildirimi iletilmiş e-posta mı? Gönderen adresi taklit edilebilir; uyarı yalnızca haber verir. */
export function isTebligatMail(mail: TebligatMail) {
  const all = `${mail.subject}\n${mail.text}`;
  return /tebli[gğ]/i.test(all) && (GIB.test(mail.from) || GIB.test(all));
}

/** İletilen e-postada ileten kişinin adı ve imzası mükellef sanılmasın diye asıl metin ayrılır. */
export function originalText(text: string) {
  const headers = [...text.matchAll(/^[>\s*]*(?:konu|subject)\s*\*?:.*$/gim)];
  const last = headers.at(-1);
  const body = last ? text.slice(last.index + last[0].length) : text;
  return body.replace(/^[>\s*]*(?:kime|to|bilgi|cc|kimden|from|gönderen)\s*\*?:.*$/gim, "");
}

/** Önce vergi ya da kimlik no, sonra tam ad aranır. Birden fazla mükellefe uyuyorsa tahmin edilmez. */
export function findClient(mail: TebligatMail, clients: OfficeClient[]) {
  const body = originalText(mail.text);
  const numbers = new Set(body.match(/(?<!\d)\d{10,11}(?!\d)/g) ?? []);
  const words = ` ${fold(body)} `;
  const byNumber = clients.filter((client) => numbers.has(client.taxNo) || numbers.has(client.tckn));
  const found = byNumber.length
    ? byNumber
    : clients.filter((client) => client.fullName.trim() && words.includes(` ${fold(client.fullName)} `));
  return found.length === 1 ? { id: found[0].id, name: found[0].name } : null;
}

export const toNotices = (mails: TebligatMail[], clients: OfficeClient[]): TebligatNotice[] =>
  mails
    .filter(isTebligatMail)
    .map((mail) => ({ id: String(mail.uid), at: mail.at, client: findClient(mail, clients) }))
    .sort((a, b) => b.at.localeCompare(a.at));
