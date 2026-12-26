/**
 * Prototip: müvekkil ve masraf kayıtları yalnızca kullanıcının tarayıcısında (IndexedDB)
 * tutulur. Kalıcı sürümde bu dosyanın yerini sunucudaki veritabanı alacak.
 */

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
  receipt: File | null;
};

type StoreName = "clients" | "entries";

let connection: Promise<IDBDatabase> | null = null;

function open() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("soral-masraf", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("clients", { keyPath: "id" });
      request.result.createObjectStore("entries", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      connection = null;
      reject(request.error);
    };
  });
  return connection;
}

async function write(stores: StoreName[], action: (tx: IDBTransaction) => void) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
    action(tx);
  });
}

async function readAll<T>(store: StoreName) {
  const db = await open();
  return new Promise<T[]>((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAll() {
  const [clients, entries] = await Promise.all([
    readAll<Client>("clients"),
    readAll<Entry>("entries"),
  ]);
  return {
    clients: clients.sort((a, b) => a.name.localeCompare(b.name, "tr")),
    entries: entries.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export const saveClient = (client: Client) =>
  write(["clients"], (tx) => tx.objectStore("clients").put(client));

export const saveEntry = (entry: Entry) =>
  write(["entries"], (tx) => tx.objectStore("entries").put(entry));

export const deleteEntry = (id: string) =>
  write(["entries"], (tx) => tx.objectStore("entries").delete(id));

export const deleteClient = (id: string, entryIds: string[]) =>
  write(["clients", "entries"], (tx) => {
    tx.objectStore("clients").delete(id);
    for (const entryId of entryIds) {
      tx.objectStore("entries").delete(entryId);
    }
  });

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
