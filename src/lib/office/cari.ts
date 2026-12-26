/**
 * Muhasebe ücreti cari hesabı: borç, ödeme, gecikme ve hatırlatma kuralları.
 * Değişiklikten sonra çalıştırın: npx jiti scripts/cari-testi.ts
 */
import { formatAmount } from "../masraf-store";
import { addMonths, monthLabel } from "./rules";

/** Kaç aylık ücret ödenmeyince hatırlatılır. */
export const LATE_LIMIT = 2;
/** Aynı mükellefe bu süre dolmadan ikinci otomatik hatırlatma gitmez. */
export const REMIND_EVERY_DAYS = 30;

export type Fee = { from: string; amount: number };
export type Account = {
  clientId: string;
  /** Ücretin borç yazıldığı ilk ay. */
  startMonth: string;
  /** Açılış bakiyesi: takipten önce kalan toplam borç, kuruş. */
  opening: number;
  /** Elle yazılan aylar (kuruş): eski borçlar ve aylık ücretten farklı olan aylar; 0 o ay ücret yok demek. */
  past: Record<string, number>;
  /** Ödenmemiş yıllık e-Defter ücretleri: yıl ve kalan tutar (kuruş). */
  ledgers: Record<string, number>;
  /** Ücret değişince eski aylar bozulmasın diye başlangıç ayıyla saklanır. */
  fees: Fee[];
  /** Kapalıysa bu mükellefe otomatik hatırlatma gitmez. */
  remind: boolean;
};
export type Entry = { id: string; clientId: string; kind: "odeme" | "borc"; date: string; amount: number; note: string;
  /** Ödeme bir yılın e-Defter ücreti içinse o yıl, değilse boş. */
  target: string;
};
export type Reminder = { clientId: string; day: string; amount: number; status: "gonderiliyor" | "gonderildi" | "hata"; auto: boolean };
/** subject ve body, her mükellefin bilgisiyle doldurulan hazır metindir. */
export type CariSettings = { auto: boolean; paymentInfo: string;
  /** Ödeme bilgisi maillere eklensin mi? */
  payment: boolean;
  subject: string; body: string; signature: string;
};
export type CariData = { accounts: Account[]; entries: Entry[]; reminders: Reminder[]; settings: CariSettings;
  /** Sitenin e-posta hesabı tanımlı mı? Değilse hiçbir mail gitmez. */
  mailReady: boolean;
  /** Maillerin gittiği adres. */
  sender: string;
};

type Debtor = { name: string; fullName: string; email: string; endMonth: string | null };
type Charge = { key: string; date: string; label: string; amount: number; month: string | null; opening: boolean };
export type Line = { key: string; date: string; label: string; debit: number; credit: number; balance: number; entry: Entry | null };
export type Statement = {
  /** Artı: mükellefin borcu, eksi: fazla ödeme. */
  balance: number;
  charged: number;
  paid: number;
  /** Bu aydan önceki, ödenmemiş tutar. */
  lateAmount: number;
  /** Bu aydan önce ödenmemiş kaç aylık ücret var; yarım ödenen ay yarım sayılır. */
  lateMonths: number;
  unpaid: string[];
  /** Tablo hücreleri: ay (2026-10), yıl (e-Defter) ya da "acilis" için yazılan ve kalan tutar. */
  cells: Record<string, { amount: number; rest: number }>;
  lines: Line[];
};

export const feeAt = (fees: Fee[], month: string) =>
  (fees.filter((fee) => fee.from <= month).at(-1) ?? fees[0])?.amount ?? 0;

/** Yeni ücreti verilen aydan başlatır; önceki ayların ücreti değişmez. */
export const withFee = (fees: Fee[], from: string, amount: number): Fee[] =>
  feeAt(fees, from) === amount && fees.length && !fees.some((fee) => fee.from > from)
    ? fees
    : [...fees.filter((fee) => fee.from < from), { from, amount }];

export function statementOf(client: Debtor, account: Account, all: Entry[], today: string): Statement {
  const current = today.slice(0, 7);
  const last = client.endMonth && client.endMonth < current ? client.endMonth : current;
  const entries = all.filter((entry) => entry.clientId === account.clientId);
  const charges: Array<Charge & { entry: Entry | null }> = [];
  for (const [year, amount] of Object.entries(account.ledgers)) {
    charges.push({ key: year, date: `${year}-01-01`, label: `${year} e-Defter ücreti`, amount, month: null, opening: false, entry: null });
  }
  const months = new Set(Object.keys(account.past).filter((month) => month <= current));
  for (let month = account.startMonth; month <= last; month = addMonths(month, 1)) {
    months.add(month);
  }
  for (const month of months) {
    const amount = account.past[month] ?? feeAt(account.fees, month);
    if (amount) {
      charges.push({ key: month, date: `${month}-01`, label: `${monthLabel(month)} ücreti`, amount, month, opening: false, entry: null });
    }
  }
  for (const entry of entries) {
    if (entry.kind === "borc") {
      charges.push({ key: entry.id, date: entry.date, label: entry.note || "Ek borç", amount: entry.amount, month: null, opening: false, entry });
    }
  }
  // Sıralama kararlıdır: aynı günde e-Defter, sonra aylık ücret, sonra ek borç gelir.
  charges.sort((a, b) => a.date.localeCompare(b.date));
  if (account.opening) {
    // Açılış bakiyesi en eski borçtur, ödeme önce ondan düşer.
    const first = `${account.startMonth}-01`;
    const date = charges.length && charges[0].date < first ? charges[0].date : first;
    charges.unshift({ key: "acilis", date, label: "Açılış bakiyesi", amount: account.opening, month: null, opening: true, entry: null });
  }

  const payments = entries.filter((entry) => entry.kind === "odeme");
  const paid = payments.reduce((total, entry) => total + entry.amount, 0);
  const charged = charges.reduce((total, charge) => total + charge.amount, 0);

  // e-Defter için alınan ödeme önce o yılı kapatır; kalanı ve diğer ödemeler aylık ücret ve eski borçtan düşer, e-Defter en sona kalır.
  let left = paid;
  const rests = new Map(charges.map((charge) => [charge, charge.amount]));
  const cover = (charge: Charge & { entry: Entry | null }, limit: number) => {
    const covered = Math.min(limit, rests.get(charge) ?? 0);
    left -= covered;
    rests.set(charge, (rests.get(charge) ?? 0) - covered);
  };
  const isLedger = (charge: Charge) => charge.key.length === 4;
  for (const charge of charges.filter(isLedger)) {
    cover(charge, payments.reduce((total, entry) => total + (entry.target === charge.key ? entry.amount : 0), 0));
  }
  for (const charge of [...charges.filter((item) => !isLedger(item)), ...charges.filter(isLedger)]) {
    cover(charge, left);
  }

  let lateAmount = 0;
  let lateMonths = 0;
  const unpaid: string[] = [];
  const cells: Statement["cells"] = {};
  for (const charge of charges) {
    const rest = rests.get(charge) ?? 0;
    cells[charge.key] = { amount: charge.amount, rest };
    if (!rest || charge.date.slice(0, 7) >= current && !charge.opening) {
      continue;
    }
    lateAmount += rest;
    unpaid.push(charge.month ? monthLabel(charge.month) : charge.label);
    if (charge.month) {
      // Eski ayda yalnızca kalan tutar yazılmış olabilir; o da yarım ay sayılsın.
      lateMonths += rest / Math.max(charge.amount, feeAt(account.fees, charge.month));
    } else if (charge.opening) {
      const fee = feeAt(account.fees, account.startMonth);
      lateMonths += fee ? rest / fee : 0;
    }
  }

  let balance = 0;
  const lines = [
    ...charges.map((charge) => ({ key: charge.key, date: charge.date, label: charge.label, debit: charge.amount, credit: 0, entry: charge.entry })),
    ...payments.map((entry) => ({ key: entry.id, date: entry.date, label: [entry.target ? `${entry.target} e-Defter ödemesi` : "Ödeme", entry.note].filter(Boolean).join(", "), debit: 0, credit: entry.amount, entry })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((line) => ({ ...line, balance: (balance += line.debit - line.credit) }));
  return { balance, charged, paid, lateAmount, lateMonths, unpaid, cells, lines };
}

export const isEmail = (value: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
export const isLate = (statement: Statement) => statement.lateMonths >= LATE_LIMIT;

/** Otomatik hatırlatma bugün gitmeli mi? Genel açma kapama ayarı buraya dahil değildir. */
export function isDue(client: Debtor, account: Account, statement: Statement, reminders: Reminder[], today: string) {
  const recent = reminders.some((item) =>
    item.clientId === account.clientId &&
    item.status !== "hata" &&
    Date.parse(today) - Date.parse(item.day) < REMIND_EVERY_DAYS * 86_400_000);
  return account.remind && isLate(statement) && isEmail(client.email) && !recent;
}

export const DEFAULT_MAIL = {
  subject: "Muhasebe ücreti hatırlatması",
  body: [
    "Sayın {unvan},",
    "",
    "Kayıtlarımıza göre aşağıdaki muhasebe ücretleriniz henüz ödenmemiş görünüyor:",
    "",
    "{borçlar}",
    "",
    "Geciken tutar: {tutar}",
    "",
    "Ödemeyi yaptıysanız bu mesajı dikkate almayın, dekontu bu e-postayı yanıtlayarak iletebilirsiniz.",
  ].join("\n"),
  signature: [
    "SORAL DANIŞMANLIK",
    "Serbest Muhasebeci Mali Müşavirlik Hizmetleri",
    "",
    "Bağlarbaşı Mah. Bağdat Cad. No: 350",
    "Kat: 4, Daire: 45, 34844 Maltepe / İstanbul",
    "Tel: +90 533 031 82 28",
    "E-posta: info@soraldanismanlik.com",
  ].join("\n"),
};

export type MailText = { subject: string; body: string };

const PLACES = /\{([^{}]*)\}/g;
const placeOf = (name: string) => name.trim().toLocaleLowerCase("tr");
const KNOWN = ["unvan", "borçlar", "tutar"];

/** Kaydedilemeyecek ayarın nedeni; sorun yoksa boş. Yanlış yazılan {…} mükellefe olduğu gibi gitmesin. */
export function settingsProblem({ subject, body }: MailText) {
  if (!subject.trim() || !body.trim()) {
    return "Konu ve mail metni boş kalamaz.";
  }
  const wrong = [...`${subject}\n${body}`.matchAll(PLACES)].find(([, name]) => !KNOWN.includes(placeOf(name)));
  return wrong ? `${wrong[0]} tanınmıyor. Yalnızca {unvan}, {borçlar} ve {tutar} kullanılabilir.` : "";
}

/** Hazır metni mükellefin borcuyla doldurur. */
export function reminderMail(client: Pick<Debtor, "name" | "fullName">, statement: Pick<Statement, "unpaid" | "lateAmount">, settings: MailText): MailText {
  const values: Record<string, string> = {
    unvan: client.fullName || client.name,
    "borçlar": statement.unpaid.map((label) => `- ${label === "Açılış bakiyesi" ? "Önceki dönemden kalan borç" : label}`).join("\n"),
    tutar: formatAmount(statement.lateAmount),
  };
  const fill = (text: string) => text.replace(PLACES, (whole, name: string) => values[placeOf(name)] ?? whole);
  return { subject: fill(settings.subject).replace(/\s+/g, " ").trim(), body: fill(settings.body).trim() };
}

/** Metinle imza arasında durur. */
export const CLOSING = "Saygılarımızla,";

/** İmzanın satırları: ilki başlıktır, boş satır aralık bırakır, "Tel:" gibi başlayanların adı kalın yazılır. */
export function signatureLines(signature: string) {
  const lines: Array<{ label: string; text: string; gap: boolean }> = [];
  let gap = false;
  for (const line of signature.trim().split("\n").map((item) => item.trim())) {
    if (line) {
      const [, label = "", text = line] = /^((?:Tel|Telefon|GSM|Cep|Faks|E-posta|Mail|Web):)\s*(.+)$/i.exec(line) ?? [];
      lines.push({ label, text, gap });
    }
    gap = !line;
  }
  return lines;
}

const LOGO = "https://www.soraldanismanlik.com/logo.png";
const toHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\n/g, "<br>");

/** Gönderilecek mail: metin, istenirse ödeme bilgisi, en altta logolu imza. */
export function composeMail({ subject, body }: MailText, settings: CariSettings, payment: boolean) {
  const paymentInfo = payment ? settings.paymentInfo.trim() : "";
  const signature = settings.signature.trim();
  return {
    subject,
    text: [body, paymentInfo && `Ödeme bilgisi:\n${paymentInfo}`, signature && `${CLOSING}\n\n${signature}`].filter(Boolean).join("\n\n"),
    html: [
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b">',
      `<p style="margin:0 0 20px">${toHtml(body)}</p>`,
      paymentInfo && `<p style="margin:0 0 20px"><strong>Ödeme bilgisi</strong><br>${toHtml(paymentInfo)}</p>`,
      signature && [
        `<p style="margin:0 0 20px">${CLOSING}</p>`,
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="background:#ffffff"><tr>',
        `<td style="padding:4px 20px 4px 4px;vertical-align:middle"><img src="${LOGO}" width="80" height="80" alt="Soral Danışmanlık" style="display:block;border:0"></td>`,
        '<td style="border-left:2px solid #112955;padding:0 8px 0 16px;vertical-align:middle;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.4;color:#112955">',
        ...signatureLines(signature).map((line, index) => {
          const style = `${index ? "" : "font-size:17px;font-weight:bold;"}${line.gap ? "padding-top:8px;" : ""}`;
          const text = line.label ? `<strong>${toHtml(line.label)}</strong> <span style="color:#21579f">${toHtml(line.text)}</span>` : toHtml(line.text);
          return `<div${style ? ` style="${style}"` : ""}>${text}</div>`;
        }),
        "</td></tr></table>",
      ].join(""),
      "</div>",
    ].filter(Boolean).join(""),
  };
}
