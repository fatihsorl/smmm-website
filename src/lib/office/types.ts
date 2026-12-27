import type { ClientType, Marks, Taxpayer } from "@/lib/office/rules";

/** Boş değer, bilginin henüz yazılmadığını gösterir. */
export const BOOK_LABELS = { bilanco: "Bilanço", isletme: "İşletme" } as const;
/** e-Fatura kullanan e-Arşiv de kullanmak zorundadır; tek başına e-Fatura olmaz. */
export const INVOICE_LABELS = { ikisi: "e-Fatura ve e-Arşiv", earsiv: "Sadece e-Arşiv" } as const;
export type BookType = keyof typeof BOOK_LABELS | "";
export type InvoiceType = keyof typeof INVOICE_LABELS | "";
/** İlk gün seçilebilen tek başına e-Fatura, ikisi birden sayılır. */
export const readInvoiceType = (value: unknown) => (value === "efatura" ? "ikisi" : (value ?? "")) as InvoiceType;
/** Şirketler her zaman bilanço esasına göre defter tutar; şahısta ikisi de olabilir. */
export const defaultBook = (type: ClientType): BookType => (type === "ŞAHIS" ? "" : "bilanco");

export type OfficeClient = Taxpayer & {
  id: string;
  /** Listede görünen kısa ad. */
  name: string;
  fullName: string;
  bookType: BookType;
  invoiceType: InvoiceType;
  taxNo: string;
  tckn: string;
  tradeNo: string;
  mersis: string;
  /** SGK işyeri sicil numaraları, virgülle ayrılır. SGK belgelerinde vergi numarası yazmaz. */
  workplaces?: string;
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

/** at: eklendiği an. */
export type Note = { id: string; title: string; body: string; at: string };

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

/** Açık oturumun ofisi; admin yalnızca Soral Danışmanlık'ta true. */
export type SessionInfo = { office: { id: string; name: string; admin: boolean; software: boolean } | null };

/** Ofisler ekranındaki satır; ofisin mükellef bilgileri burada yer almaz. */
export type OfficeRow = {
  id: string; name: string; email: string; username: string; active: boolean;
  /** Danışan, iş ve ödeme ekranları açık. */
  software: boolean;
  /** Ayda okunabilecek fiş dosyası. */
  receiptLimit: number;
  since: string; clients: number;
  /** Bu ay okunan fiş dosyası. */
  files: number;
};
export type NewLogin = { username: string; password: string };
