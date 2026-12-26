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

export const EMPTY_SECRETS: Secrets = {
  gibUser: "", gibPassword: "", sgkUser: "", sgkCode: "", sgkSystem: "", sgkWorkplace: "",
};

export type OfficeData = {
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
