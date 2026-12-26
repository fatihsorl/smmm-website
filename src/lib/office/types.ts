import type { Marks, Taxpayer } from "@/lib/office/rules";

export type OfficeClient = Taxpayer & {
  id: string;
  /** Listede görünen kısa ad. */
  name: string;
  fullName: string;
  taxNo: string;
  tckn: string;
  tradeNo: string;
  mersis: string;
  capital: string;
  address: string;
  phone: string;
  email: string;
  /** Aylık ücret, kuruş. */
  fee: number | null;
  /** Yılda bir alınan e-Defter ücreti, kuruş. */
  ledgerFee: number | null;
  note: string;
};

export type Secrets = {
  gibUser: string;
  gibPassword: string;
  sgkUser: string;
  sgkCode: string;
  sgkSystem: string;
  sgkWorkplace: string;
};

/** Müşavirin kendi şifre defteri. */
export type VaultSection = { title: string; rows: Array<{ label: string; value: string }> };

export const EMPTY_SECRETS: Secrets = {
  gibUser: "", gibPassword: "", sgkUser: "", sgkCode: "", sgkSystem: "", sgkWorkplace: "",
};

/** Beyannamesi takip edilmeyen ama makbuz kesilen kişi. */
export type Person = { id: string; name: string; taxNo: string; tckn: string; note: string };

/** Anahtar: mükellef ya da kişi kimliği ve makbuz ayı; değer kuruş. Kayıt yoksa makbuz kesilmemiştir. */
export type Receipts = Record<string, number>;
export const receiptKey = (ownerId: string, month: string) => `${ownerId}|${month}`;

export type OfficeData = {
  people: Person[];
  receipts: Receipts;
  clients: OfficeClient[];
  marks: Marks;
  official: Record<string, string>;
  /** GİB takvimine ulaşılamadıysa false; tarihler yasal günlere göre hesaplanır. */
  calendarOk: boolean;
  /** GİB takviminde olup kurallarda karşılığı bulunmayan kayıtlar. */
  unknown: string[];
  today: string;
};

export type ImportRow = {
  name: string;
  type: string;
  duties: string[];
  approved: number;
  hasGib: boolean;
  hasSgk: boolean;
  exists: boolean;
  warnings: string[];
};
export type ImportPreview = { month: string; rows: ImportRow[]; added: number };
