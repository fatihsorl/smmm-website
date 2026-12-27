import { addMonths, splitMonth, type Kind, type MarkStatus } from "@/lib/office/rules";
import type { CariData, CariSettings, Entry, MailText } from "@/lib/office/cari";
import type { Filing } from "@/lib/office/ebeyan";
import type { SlipData, SlipKind } from "@/lib/office/slips";
import type { Deadline, Papers, Step } from "@/lib/office/tasks";
import type { WorkData, WorkType } from "@/lib/office/work";
import type { ImportPreview, NewLogin, Note, OfficeClient, OfficeData, OfficeRow, Person, Secrets, SessionInfo, VaultSection } from "@/lib/office/types";

export class SessionExpired extends Error {}

type Backend = (path: string, method: string, body: unknown) => Promise<unknown>;
let demo: Backend | null = null;
/** Demo sayfası istekleri sunucu yerine tarayıcıdaki örnek veriye yönlendirir. */
export const setBackend = (backend: Backend) => { demo = backend; };

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  if (demo) {
    return (await demo(path, method, body)) as T;
  }
  let response: Response;
  try {
    const isForm = body instanceof FormData;
    response = await fetch(`/api/yonetim${path}`, {
      method,
      cache: "no-store",
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Bağlantı kurulamadı, internetinizi kontrol edin.");
  }
  const data = (await response.json().catch(() => ({}))) as { message?: string };
  if (response.ok) {
    return data as T;
  }
  if (response.status === 401 && path !== "/login") {
    throw new SessionExpired("Oturum süresi doldu, tekrar giriş yapın.");
  }
  throw new Error(data.message ?? "İşlem yapılamadı, tekrar deneyin.");
}

/** Fatura istekleri: dosya ya da Excel döndüğü için yanıt olduğu gibi verilir. */
export async function postInvoices(path: string, body: FormData | object) {
  if (demo) {
    await demo(`/invoices${path}`, "POST", body);
  }
  const isForm = body instanceof FormData;
  const response = await fetch(`/api/yonetim/invoices${path}`, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
  });
  if (response.status === 401) {
    throw new SessionExpired("Oturum süresi doldu, tekrar giriş yapın.");
  }
  return response;
}

export const loadSession = async () => (await call<SessionInfo>("/session")).office;
export const login = (username: string, password: string) => call("/login", "POST", { username, password });
export const loadOffices = () => call<OfficeRow[]>("/offices");
export type OfficeForm = Pick<OfficeRow, "name" | "email" | "receiptLimit">;
export const addOffice = (office: OfficeForm & { username: string }) => call<NewLogin>("/offices", "POST", office);
export const saveOffice = (office: OfficeForm & { id: string; active: boolean; software: boolean }) => call("/offices", "PUT", office);
export const deleteOffice = (id: string, name: string) => call("/offices", "DELETE", { id, name });
export const resetOfficePassword = (id: string) => call<NewLogin>("/offices/password", "POST", { id });
export const loadWork = () => call<WorkData>("/work");
export const saveWork = (type: WorkType, item: object) => call("/work", "POST", { ...item, type });
export const deleteWork = (type: WorkType, id: string) => call(`/work?type=${type}&id=${id}`, "DELETE");
export const logout = () => call("/logout", "POST");
export const loadOffice = () => call<OfficeData>("");
export const loadCari = () => call<CariData>("/cari");
export const startAccounts = (clientIds: string[], startMonth: string) => call("/cari", "POST", { clientIds, startMonth });
export const saveAccount = (account: { clientId: string; startMonth: string; opening: number; fee: number; feeFrom: string; remind: boolean; ledgerFee: number | null }) =>
  call("/cari", "PUT", account);
export const saveCell = (clientId: string, key: string, amount: number | null) => call("/cari/cell", "PUT", { clientId, key, amount });
export const saveLedgerFees = (fees: Record<string, number | null>) => call("/clients/ledger", "PUT", { fees });
export const saveEntry = (entry: Entry) => call("/cari/entries", "POST", entry);
export const deleteEntry = (id: string) => call(`/cari/entries?id=${id}`, "DELETE");
export const saveCariSettings = (settings: CariSettings) => call("/cari/settings", "PUT", settings);
export const saveRemind = (clientId: string, remind: boolean) => call("/cari/remind", "PUT", { clientId, remind });
export const sendTestMail = (settings: CariSettings) => call("/cari/settings", "POST", settings);
export const sendReminder = (clientId: string, mail: MailText & { payment: boolean }) => call("/cari/remind", "POST", { clientId, ...mail });
export const loadSlips = () => call<SlipData>("/slips");
export const saveSlipTemplate = (kind: SlipKind, template: MailText) => call("/slips", "PUT", { kind, ...template });
export function sendSlips(clientId: string, month: string, mail: MailText, files: File[], again: boolean) {
  const body = new FormData();
  Object.entries({ clientId, month, subject: mail.subject, body: mail.body, again: again ? "1" : "" })
    .forEach(([key, value]) => body.append(key, value));
  files.forEach((file) => body.append("files", file));
  return call("/slips", "POST", body);
}
export const saveClient = (client: OfficeClient) => call("/clients", "POST", client);
export const saveMark = (clientId: string, month: string, kind: Kind, status: MarkStatus | null) =>
  call<{ at: string | null }>("/marks", "POST", { clientId, month, kind, status });
export const mailDifferences = (filings: Filing[]) => call<{ to: string }>("/ebeyan", "POST", { filings });
export const loadSecrets = (id: string) => call<Secrets>(`/clients/${id}/secrets`);
export const loadAllSecrets = () => call<Record<string, Secrets>>("/secrets");
export const saveSecrets = (id: string, secrets: Secrets) => call(`/clients/${id}/secrets`, "PUT", secrets);
export const loadNotes = () => call<Note[]>("/notes");
export const saveNote = (note: Note) => call("/notes", "POST", note);
export const deleteNote = (id: string) => call(`/notes?id=${id}`, "DELETE");
export const loadDeadlines = () => call<Deadline[]>("/deadlines");
export const saveDeadline = (item: Deadline) => call("/deadlines", "POST", item);
export const deleteDeadline = (id: string) => call(`/deadlines?id=${id}`, "DELETE");
export const loadPapers = () => call<Papers>("/papers");
export const savePaper = (clientId: string, month: string, step: Step, done: boolean) => call("/papers", "POST", { clientId, month, step, done });
export const changePassword = (current: string, next: string) =>
  call("/password", "POST", { current, next });

export const saveReceipt = (ownerId: string, month: string, amount: number | null) =>
  call("/smm", "POST", { ownerId, month, amount });
export const savePerson = (person: Person) => call("/smm/people", "POST", person);
export const deletePerson = (id: string) => call(`/smm/people?id=${id}`, "DELETE");
export function sendReceiptSheet(file: File) {
  const body = new FormData();
  body.append("file", file);
  return call<{ people: number; receipts: number; different: string[] }>("/smm/import", "POST", body);
}

export const loadVault = () => call<VaultSection[]>("/vault");
export const saveVault = (sections: VaultSection[]) => call("/vault", "PUT", sections);
export function sendVaultSheet(file: File) {
  const body = new FormData();
  body.append("file", file);
  return call<{ added: number }>("/vault/import", "POST", body);
}

export function sendWorkbook(file: File, commit: boolean) {
  const body = new FormData();
  body.append("file", file);
  if (commit) {
    body.append("commit", "1");
  }
  return call<ImportPreview>("/import", "POST", body);
}

/** Ayın listesini Excel yedeği olarak indirir. */
export async function downloadMonth(month: string) {
  if (demo) {
    await demo("/export", "GET", null);
  }
  const response = await fetch(`/api/yonetim/export?month=${month}`, { cache: "no-store" }).catch(() => null);
  if (response?.status === 401) {
    throw new SessionExpired("Oturum süresi doldu, tekrar giriş yapın.");
  }
  if (!response?.ok) {
    throw new Error("Excel hazırlanamadı, tekrar deneyin.");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `beyannameler-${month}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const LOCATIVE = [
  "Ocak’ta", "Şubat’ta", "Mart’ta", "Nisan’da", "Mayıs’ta", "Haziran’da",
  "Temmuz’da", "Ağustos’ta", "Eylül’de", "Ekim’de", "Kasım’da", "Aralık’ta",
];
export const inMonth = (month: string) => LOCATIVE[Number(month.slice(5)) - 1];

const dayMonth = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
export const shortDate = (iso: string) => dayMonth.format(new Date(iso));
export const longDate = (iso: string) => weekday.format(new Date(iso));
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
export const daysLeft = (today: string, date: string) => {
  const days = daysBetween(today, date);
  return days === 0 ? "bugün son gün" : days > 0 ? `${days} gün kaldı` : `${-days} gün geçti`;
};

/** Bu aydan başlayan 12 ay; seçilen ay dışarıdaysa onu içeren 12'lik dilim. */
export function planMonths(month: string, today: string) {
  const index = (value: string) => splitMonth(value)[0] * 12 + splitMonth(value)[1];
  const current = today.slice(0, 7);
  const start = addMonths(current, Math.floor((index(month) - index(current)) / 12) * 12);
  return Array.from({ length: 12 }, (_, step) => addMonths(start, step));
}

/** "28 Aralık" ya da aynı aydaki iki gün için "10 ve 14 Aralık". */
export function joinDates(dates: string[]) {
  const sameMonth = dates.every((date) => date.slice(0, 7) === dates[0].slice(0, 7));
  return sameMonth && dates.length > 1
    ? `${dates.slice(0, -1).map((date) => Number(date.slice(8))).join(", ")} ve ${shortDate(dates[dates.length - 1])}`
    : dates.map(shortDate).join(", ");
}

export const TYPE_LABELS = { LTD: "Limited şirket", AŞ: "Anonim şirket", ŞAHIS: "Şahıs" } as const;

/** Listede aranan metin; büyük küçük harf ve boşluk farkı önemsenmez. */
export const matches = (client: OfficeClient, query: string) => {
  const fold = (value: string) => value.toLocaleLowerCase("tr").replace(/\s+/g, " ");
  return fold([client.name, client.fullName, client.taxNo, client.tckn].join(" ")).includes(fold(query.trim()));
};
