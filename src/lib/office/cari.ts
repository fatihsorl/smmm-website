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
  /** Takip başlamadan önceki borç, kuruş. */
  opening: number;
  /** Takip başlamadan önceki ödenmemiş aylar: ay ve kalan tutar (kuruş). */
  past: Record<string, number>;
  /** Ödenmemiş yıllık e-Defter ücretleri: yıl ve kalan tutar (kuruş). */
  ledgers: Record<string, number>;
  /** Ücret değişince eski aylar bozulmasın diye başlangıç ayıyla saklanır. */
  fees: Fee[];
  /** Kapalıysa bu mükellefe otomatik hatırlatma gitmez. */
  remind: boolean;
};
export type Entry = { id: string; clientId: string; kind: "odeme" | "borc"; date: string; amount: number; note: string };
export type Reminder = { clientId: string; day: string; amount: number; status: "gonderiliyor" | "gonderildi" | "hata"; auto: boolean };
export type CariSettings = { auto: boolean; paymentInfo: string };
export type CariData = { accounts: Account[]; entries: Entry[]; reminders: Reminder[]; settings: CariSettings };

type Debtor = { name: string; fullName: string; email: string; endMonth: string | null };
type Charge = { date: string; label: string; amount: number; month: string | null; opening: boolean };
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
  for (const [month, amount] of Object.entries(account.past)) {
    // Takip başlangıcı geriye alınırsa o aylar zaten ücretten yazılır, iki kez sayılmaz.
    if (month < account.startMonth) {
      charges.push({ date: `${month}-01`, label: `${monthLabel(month)} ücreti`, amount, month, opening: false, entry: null });
    }
  }
  for (const [year, amount] of Object.entries(account.ledgers)) {
    charges.push({ date: `${year}-01-01`, label: `${year} e-Defter ücreti`, amount, month: null, opening: false, entry: null });
  }
  if (account.opening) {
    charges.push({ date: `${account.startMonth}-01`, label: "Önceki dönemden devir", amount: account.opening, month: null, opening: true, entry: null });
  }
  for (let month = account.startMonth; month <= last; month = addMonths(month, 1)) {
    const amount = feeAt(account.fees, month);
    if (amount) {
      charges.push({ date: `${month}-01`, label: `${monthLabel(month)} ücreti`, amount, month, opening: false, entry: null });
    }
  }
  for (const entry of entries) {
    if (entry.kind === "borc") {
      charges.push({ date: entry.date, label: entry.note || "Ek borç", amount: entry.amount, month: null, opening: false, entry });
    }
  }
  // Sıralama kararlıdır: aynı günde devir, sonra aylık ücret, sonra ek borç gelir.
  charges.sort((a, b) => a.date.localeCompare(b.date));

  const payments = entries.filter((entry) => entry.kind === "odeme");
  const paid = payments.reduce((total, entry) => total + entry.amount, 0);
  const charged = charges.reduce((total, charge) => total + charge.amount, 0);

  let left = paid;
  let lateAmount = 0;
  let lateMonths = 0;
  const unpaid: string[] = [];
  for (const charge of charges) {
    const covered = Math.min(left, charge.amount);
    left -= covered;
    const rest = charge.amount - covered;
    if (!rest || charge.date.slice(0, 7) >= current && !charge.opening) {
      continue;
    }
    lateAmount += rest;
    unpaid.push(charge.month ? monthLabel(charge.month) : charge.label);
    if (charge.month) {
      // Eski ayda yalnızca kalan tutar yazılmış olabilir; o da yarım ay sayılsın.
      const full = charge.month < account.startMonth ? feeAt(account.fees, account.startMonth) : 0;
      lateMonths += rest / Math.max(charge.amount, full);
    } else if (charge.opening) {
      const fee = feeAt(account.fees, account.startMonth);
      lateMonths += fee ? rest / fee : 0;
    }
  }

  let balance = 0;
  const lines = [
    ...charges.map((charge) => ({ key: charge.entry?.id ?? `${charge.label}|${charge.date}`, date: charge.date, label: charge.label, debit: charge.amount, credit: 0, entry: charge.entry })),
    ...payments.map((entry) => ({ key: entry.id, date: entry.date, label: entry.note || "Ödeme", debit: 0, credit: entry.amount, entry })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((line) => ({ ...line, balance: (balance += line.debit - line.credit) }));
  return { balance, charged, paid, lateAmount, lateMonths, unpaid, lines };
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

export function reminderMail(client: Debtor, statement: Statement, paymentInfo: string) {
  return {
    subject: "Muhasebe ücreti hatırlatması",
    text: [
      `Sayın ${client.fullName || client.name},`,
      "",
      "Kayıtlarımıza göre aşağıdaki muhasebe ücretleriniz henüz ödenmemiş görünüyor:",
      "",
      ...statement.unpaid.map((label) => `- ${label}`),
      "",
      `Geciken tutar: ${formatAmount(statement.lateAmount)}`,
      ...(paymentInfo ? ["", "Ödeme bilgisi:", paymentInfo] : []),
      "",
      "Ödemeyi yaptıysanız bu mesajı dikkate almayın, dekontu bu e-postayı yanıtlayarak iletebilirsiniz.",
      "",
      "Saygılarımızla,",
      "Soral Danışmanlık",
    ].join("\n"),
  };
}
