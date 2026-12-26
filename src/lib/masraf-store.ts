export type Client = {
  id: string;
  name: string;
  phone: string;
  caseNo: string;
};

export type Entry = {
  id: string;
  clientId: string;
  /** masraf: müvekkil için harcanan, odeme: müvekkilden alınan avans / ödeme */
  type: "masraf" | "odeme";
  date: string;
  /** Kuruş cinsinden tam sayı. */
  amount: number;
  category: string;
  seller: string;
  receiptNo: string;
  note: string;
  receiptName: string | null;
  receiptType: string | null;
};

export class SessionExpired extends Error {}

export async function api<T = unknown>(path: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(`/api/masraf${path}`, { cache: "no-store", ...init });
  } catch {
    throw new Error("Bağlantı kurulamadı, internetinizi kontrol edin.");
  }
  if (response.ok) {
    return (await response.json()) as T;
  }
  const data = (await response.json().catch(() => ({}))) as { message?: string };
  if (response.status === 401 && path !== "/login") {
    throw new SessionExpired("Oturum süresi doldu, tekrar giriş yapın.");
  }
  if (response.status === 413) {
    throw new Error("Dosya çok büyük, 4 MB altında bir dosya seçin.");
  }
  throw new Error(data.message ?? "İşlem yapılamadı, tekrar deneyin.");
}

export const postJson = (path: string, body: unknown) =>
  api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export async function loadAll() {
  const data = await api<{ name: string; clients: Client[]; entries: Entry[] }>("");
  data.clients.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return data;
}

export const saveClient = (client: Client) => postJson("/clients", client);

export function saveEntry(entry: Entry, receipt: File | null) {
  const body = new FormData();
  for (const key of ["id", "clientId", "type", "date", "category", "seller", "receiptNo", "note"] as const) {
    body.append(key, entry[key]);
  }
  body.append("amount", String(entry.amount));
  if (receipt) {
    body.append("receipt", receipt);
  }
  return api("/entries", { method: "POST", body });
}

export const deleteEntry = (id: string) => api(`/entries/${id}`, { method: "DELETE" });

export const deleteClient = (id: string) => api(`/clients/${id}`, { method: "DELETE" });

export const receiptUrl = (entry: Entry) => `/api/masraf/entries/${entry.id}/receipt`;

export async function fetchReceipt(entry: Entry) {
  const response = await fetch(receiptUrl(entry), { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Fişler indirilemedi, tekrar deneyin.");
  }
  return new File([await response.blob()], entry.receiptName ?? "fis", {
    type: entry.receiptType ?? "",
  });
}

/** "1.250,50", "1250.50" ve "1.250" yazımlarını kuruşa çevirir; geçersizse null. */
export function parseAmount(text: string) {
  const value = text.replace(/[\s₺]|TL/gi, "");
  const plain =
    value.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(value)
      ? value.replace(/\./g, "").replace(",", ".")
      : value;
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) {
    return null;
  }
  const amount = Math.round(Number(plain) * 100);
  return amount > 0 ? amount : null;
}

const money = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatAmount = (amount: number) => `${money.format(amount / 100)} TL`;

export const todayIso = () => new Date().toLocaleDateString("sv-SE");

export const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : "İşlem yapılamadı, tekrar deneyin.";

export const formatDate = (iso: string) => iso.split("-").reverse().join(".");

export function totalsOf(entries: Entry[]) {
  let spent = 0;
  let paid = 0;
  for (const entry of entries) {
    if (entry.type === "masraf") {
      spent += entry.amount;
    } else {
      paid += entry.amount;
    }
  }
  return { spent, paid, due: spent - paid };
}
