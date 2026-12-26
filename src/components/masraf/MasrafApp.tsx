"use client";

import { useCallback, useEffect, useState } from "react";
import type { InvoiceRow } from "@/lib/invoice-types";
import {
  deleteClient,
  deleteEntry,
  formatAmount,
  formatDate,
  loadAll,
  parseAmount,
  saveClient,
  saveEntry,
  totalsOf,
  type Client,
  type Entry,
} from "@/lib/masraf-store";
import { compressImage, isPdfFile } from "@/lib/upload-files";

const CATEGORIES = [
  "Yol / yakıt",
  "Otopark / köprü",
  "Konaklama",
  "Yemek",
  "Harç / noter",
  "Posta / kargo",
  "Bilirkişi / keşif",
  "Diğer",
];

const CARD = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const INPUT =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base outline-none focus:border-[#21579f] focus:ring-2 focus:ring-[#21579f]/20";
const PRIMARY =
  "rounded-xl bg-[#21579f] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1a4783] disabled:opacity-50";
const SECONDARY =
  "rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-[#21579f] hover:bg-slate-50";

const todayIso = () => new Date().toLocaleDateString("sv-SE");

function dueLabel(due: number) {
  if (due > 0) return "Alacağınız";
  if (due < 0) return "Kalan avans";
  return "Hesap kapalı";
}

/** Fişten okunan satırları tek masrafa indirger (her KDV oranı ayrı satır geliyor). */
function summarize(rows: InvoiceRow[]) {
  const receipts = new Set(rows.map((row) => `${row.fisNo}|${row.belgeTarihi}|${row.tcknVkn}`));
  const total = rows.reduce((sum, row) => sum + Math.round((row.kdvDahilToplam ?? 0) * 100), 0);
  const warnings = rows
    .flatMap((row) => row.notes.split(" · "))
    .filter((note) => note && !note.startsWith("Vergi dairesi"));
  if (receipts.size > 1) {
    warnings.unshift(`Dosyada ${receipts.size} ayrı fiş görünüyor, toplamları yazıldı`);
  }
  return {
    total,
    date: rows[0].belgeTarihi,
    seller: `${rows[0].soyadiUnvan} ${rows[0].adiUnvanDevami}`.trim(),
    receiptNo: receipts.size > 1 ? "" : rows[0].fisNo,
    warnings: [...new Set(warnings)],
  };
}

async function readReceipt(file: File) {
  const body = new FormData();
  body.append("files", file);
  const response = await fetch("/api/admin/extract", { method: "POST", body });
  if (response.status === 401) {
    throw new Error("Oturum süresi doldu, sayfayı yenileyip tekrar girin.");
  }
  const data = (await response.json().catch(() => ({}))) as {
    rows?: InvoiceRow[];
    message?: string;
  };
  if (!response.ok || !data.rows?.length) {
    throw new Error(data.message ?? "Fiş okunamadı.");
  }
  return summarize(data.rows);
}

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function ReceiptLink({ file }: { file: File }) {
  const url = useObjectUrl(file);
  return (
    <a
      href={url || undefined}
      target="_blank"
      rel="noreferrer"
      className="font-semibold text-[#21579f] underline"
    >
      Fişi aç
    </a>
  );
}

function ReceiptImage({ file, alt, className }: { file: File; alt: string; className: string }) {
  const url = useObjectUrl(file);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} className={className} /> : null;
}

function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.ok) {
        onDone();
        return;
      }
      const data = (await response.json()) as { message?: string };
      setError(data.message ?? "Giriş başarısız.");
    } catch {
      setError("Bağlantı hatası.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${CARD} mx-auto mt-10 max-w-sm space-y-4`}>
      <h1 className="text-xl font-bold">Müvekkil masraf takibi</h1>
      <label className="block text-sm font-medium">
        Şifre
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={INPUT}
        />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className={`${PRIMARY} w-full`}>
        {busy ? "Giriliyor…" : "Giriş yap"}
      </button>
    </form>
  );
}

function ClientForm({ onSave, onCancel }: { onSave: (client: Client) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [caseNo, setCaseNo] = useState("");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) {
          onSave({
            id: crypto.randomUUID(),
            name: name.trim(),
            phone: phone.trim(),
            caseNo: caseNo.trim(),
          });
        }
      }}
      className={`${CARD} space-y-3`}
    >
      <h2 className="font-bold">Yeni müvekkil</h2>
      <label className="block text-sm font-medium">
        Ad soyad / unvan
        <input required value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Cep telefonu (isteğe bağlı)
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={INPUT} />
        </label>
        <label className="block text-sm font-medium">
          Dosya no (isteğe bağlı)
          <input value={caseNo} onChange={(e) => setCaseNo(e.target.value)} className={INPUT} />
        </label>
      </div>
      <div className="flex gap-2">
        <button className={PRIMARY}>Kaydet</button>
        <button type="button" onClick={onCancel} className={SECONDARY}>Vazgeç</button>
      </div>
    </form>
  );
}

function EntryForm({
  type,
  clients,
  clientId: initialClientId,
  onSave,
  onCancel,
}: {
  type: Entry["type"];
  clients: Client[];
  clientId: string;
  onSave: (entry: Entry) => void;
  onCancel: () => void;
}) {
  const [clientId, setClientId] = useState(initialClientId);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso);
  const [category, setCategory] = useState("");
  const [seller, setSeller] = useState("");
  const [receiptNo, setReceiptNo] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const isExpense = type === "masraf";

  async function pickReceipt(file: File | undefined) {
    if (!file) {
      return;
    }
    setReading(true);
    setMessage("");
    setReceipt(file);
    try {
      const small = await compressImage(file);
      setReceipt(small);
      const result = await readReceipt(small);
      setAmount(result.total ? (result.total / 100).toFixed(2).replace(".", ",") : "");
      setDate(result.date);
      setSeller(result.seller);
      setReceiptNo(result.receiptNo);
      setMessage(["Fiş okundu, bilgileri kontrol edin.", ...result.warnings].join(" · "));
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "Fiş okunamadı.";
      setMessage(`${reason} Fiş eklendi, bilgileri elle yazabilirsiniz.`);
    } finally {
      setReading(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseAmount(amount);
    if (parsed === null) {
      setError("Tutarı 1.250,50 şeklinde yazın.");
      return;
    }
    onSave({
      id: crypto.randomUUID(),
      clientId,
      type,
      date,
      amount: parsed,
      category: isExpense ? category : "",
      seller: seller.trim(),
      receiptNo: receiptNo.trim(),
      note: note.trim(),
      receipt,
    });
  }

  return (
    <form onSubmit={submit} className={`${CARD} space-y-3`}>
      <h2 className="font-bold">{isExpense ? "Masraf ekle" : "Alınan avans / ödeme"}</h2>
      <label className="block text-sm font-medium">
        Müvekkil
        <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className={INPUT}>
          <option value="">Seçin</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}{client.caseNo ? ` (${client.caseNo})` : ""}
            </option>
          ))}
        </select>
      </label>

      {isExpense && (
        <div>
          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-[#21579f]/40 bg-[#f6f9ff] p-4 text-center text-sm font-semibold text-[#21579f] focus-within:ring-2 focus-within:ring-[#21579f]/40">
            {reading ? "Fiş okunuyor…" : receipt ? "Fişi değiştir" : "Fişin fotoğrafını çek veya dosya seç"}
            <input
              type="file"
              accept="image/*,application/pdf"
              disabled={reading}
              className="sr-only"
              onChange={(event) => {
                void pickReceipt(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {receipt && !isPdfFile(receipt) && (
            <ReceiptImage file={receipt} alt="Eklenen fiş" className="mx-auto mt-3 max-h-56 rounded-lg" />
          )}
          {receipt && isPdfFile(receipt) && <p className="mt-2 text-sm">{receipt.name}</p>}
          <p role="status" className="mt-2 text-sm text-slate-600">{message}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">
          Tutar (TL)
          <input
            required
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError("");
            }}
            className={INPUT}
          />
        </label>
        <label className="block text-sm font-medium">
          Tarih
          <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} />
        </label>
      </div>

      {isExpense && (
        <>
          <label className="block text-sm font-medium">
            Masraf türü
            <select required value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT}>
              <option value="">Seçin</option>
              {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium">
              Satıcı
              <input value={seller} onChange={(e) => setSeller(e.target.value)} className={INPUT} />
            </label>
            <label className="block text-sm font-medium">
              Fiş no
              <input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} className={INPUT} />
            </label>
          </div>
        </>
      )}
      <label className="block text-sm font-medium">
        Not
        <input
          value={note}
          placeholder={isExpense ? "Örn. Ankara duruşması" : "Örn. Havale"}
          onChange={(e) => setNote(e.target.value)}
          className={INPUT}
        />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button disabled={reading} className={PRIMARY}>Kaydet</button>
        <button type="button" onClick={onCancel} className={SECONDARY}>Vazgeç</button>
      </div>
    </form>
  );
}

function entryTitle(entry: Entry) {
  return entry.type === "odeme" ? "Alınan avans / ödeme" : entry.category;
}

function entryDetail(entry: Entry) {
  return [entry.seller, entry.receiptNo && `Fiş no ${entry.receiptNo}`, entry.note]
    .filter(Boolean)
    .join(" · ");
}

function statementText(client: Client, entries: Entry[]) {
  const { spent, paid, due } = totalsOf(entries);
  const lines = [...entries].reverse().map((entry) => {
    const sign = entry.type === "odeme" ? "-" : "";
    const detail = entry.note || entry.seller;
    return `${formatDate(entry.date)} ${entryTitle(entry)}${detail ? ` (${detail})` : ""}: ${sign}${formatAmount(entry.amount)}`;
  });
  return [
    `Sayın ${client.name},`,
    `${client.caseNo ? `${client.caseNo} numaralı dosyanız` : "Dosyanız"} için yapılan masrafların dökümü:`,
    "",
    ...lines,
    "",
    `Toplam masraf: ${formatAmount(spent)}`,
    `Alınan: ${formatAmount(paid)}`,
    due < 0 ? `Kalan avans: ${formatAmount(-due)}` : `Ödenecek: ${formatAmount(due)}`,
  ].join("\n");
}

function whatsappUrl(client: Client, text: string) {
  const digits = client.phone.replace(/\D/g, "").replace(/^0+/, "");
  const phone = digits.length === 10 ? `90${digits}` : digits;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Yalnızca yazdırırken / PDF alırken görünür. */
function Statement({ client, entries }: { client: Client; entries: Entry[] }) {
  const { spent, paid, due } = totalsOf(entries);
  const ordered = [...entries].reverse();
  const withReceipt = ordered.filter((entry) => entry.receipt);
  return (
    <div className="hidden text-sm text-black print:block">
      <h1 className="text-xl font-bold">Masraf dökümü</h1>
      <p className="mt-1">
        {client.name}{client.caseNo ? `, dosya no ${client.caseNo}` : ""}
      </p>
      <p>Düzenleme tarihi: {formatDate(todayIso())}</p>
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1">Tarih</th>
            <th>İşlem</th>
            <th>Açıklama</th>
            <th className="text-right">Tutar</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((entry) => (
            <tr key={entry.id} className="border-b border-slate-300">
              <td className="py-1 pr-3">{formatDate(entry.date)}</td>
              <td className="pr-3">{entryTitle(entry)}</td>
              <td className="pr-3">{entryDetail(entry)}</td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {entry.type === "odeme" ? "-" : ""}{formatAmount(entry.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 text-right tabular-nums">
        <p>Toplam masraf: {formatAmount(spent)}</p>
        <p>Alınan: {formatAmount(paid)}</p>
        <p className="font-bold">
          {due < 0 ? "Kalan avans" : "Ödenecek"}: {formatAmount(Math.abs(due))}
        </p>
      </div>
      {withReceipt.map((entry) => {
        const file = entry.receipt as File;
        const caption = `${formatDate(entry.date)}, ${entryTitle(entry)}, ${formatAmount(entry.amount)}`;
        return (
          <figure key={entry.id} className="mt-6 break-inside-avoid">
            <figcaption className="mb-2 font-semibold">
              {caption}{isPdfFile(file) ? ` (fiş ayrı PDF: ${file.name})` : ""}
            </figcaption>
            {!isPdfFile(file) && (
              <ReceiptImage file={file} alt={caption} className="max-h-[22cm] max-w-full" />
            )}
          </figure>
        );
      })}
    </div>
  );
}

function ClientDetail({
  client,
  entries,
  onDeleteEntry,
  onDeleteClient,
}: {
  client: Client;
  entries: Entry[];
  onDeleteEntry: (entry: Entry) => void;
  onDeleteClient: () => void;
}) {
  const { spent, paid, due } = totalsOf(entries);
  const receipts = entries.flatMap((entry) => (entry.receipt ? [entry.receipt] : []));
  const canShareReceipts =
    receipts.length > 0 &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: receipts });

  return (
    <>
      <div className={CARD}>
        <h1 className="text-xl font-bold">{client.name}</h1>
        <p className="text-sm text-slate-600">
          {[client.caseNo && `Dosya no ${client.caseNo}`, client.phone].filter(Boolean).join(" · ")}
        </p>
        <p className="mt-4 text-sm text-slate-600">{dueLabel(due)}</p>
        <p className="text-3xl font-bold tabular-nums">{formatAmount(Math.abs(due))}</p>
        <p className="mt-1 text-sm text-slate-600">
          Masraf {formatAmount(spent)}, alınan {formatAmount(paid)}
        </p>
        {entries.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={whatsappUrl(client, statementText(client, entries))}
              target="_blank"
              rel="noreferrer"
              className={SECONDARY}
            >
              WhatsApp ile döküm gönder
            </a>
            {canShareReceipts && (
              <button
                type="button"
                className={SECONDARY}
                // Kullanıcı paylaşımı kapatınca da hata döner; yapılacak bir şey yok.
                onClick={() => void navigator.share({ files: receipts }).catch(() => {})}
              >
                Fişleri paylaş
              </button>
            )}
            <button type="button" className={SECONDARY} onClick={() => window.print()}>
              Fişlerle PDF al / yazdır
            </button>
          </div>
        )}
      </div>

      <ul className="space-y-2">
        {entries.map((entry) => (
          <li key={entry.id} className={CARD}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{entryTitle(entry)}</p>
                <p className="break-words text-sm text-slate-600">
                  {[formatDate(entry.date), entryDetail(entry)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <p
                className={`whitespace-nowrap font-bold tabular-nums ${entry.type === "odeme" ? "text-emerald-700" : ""}`}
              >
                {entry.type === "odeme" ? "-" : ""}{formatAmount(entry.amount)}
              </p>
            </div>
            <div className="mt-2 flex gap-4 text-sm">
              {entry.receipt && <ReceiptLink file={entry.receipt} />}
              {entry.type === "masraf" && !entry.receipt && (
                <span className="font-medium text-amber-800">Fiş eklenmedi</span>
              )}
              <button type="button" onClick={() => onDeleteEntry(entry)} className="text-red-700 underline">
                Sil
              </button>
            </div>
          </li>
        ))}
      </ul>
      {entries.length === 0 && (
        <p className={`${CARD} text-sm text-slate-600`}>Bu müvekkile henüz masraf yazılmadı.</p>
      )}
      <button type="button" onClick={onDeleteClient} className="text-sm text-red-700 underline">
        Müvekkili sil
      </button>
    </>
  );
}

export default function MasrafApp() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<"" | "client" | Entry["type"]>("");
  const [error, setError] = useState("");

  const checkSession = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/session", { cache: "no-store" });
      const data = (await response.json()) as { authenticated: boolean };
      setAuthenticated(data.authenticated);
    } catch {
      setError("Bağlantı kurulamadı, sayfayı yenileyin.");
    }
  }, []);

  /** İşlemi yapar, listeyi tazeler; kayıt başarısızsa formu açık bırakır. */
  const run = useCallback(async (action?: () => Promise<void>) => {
    setError("");
    try {
      await action?.();
      const data = await loadAll();
      setClients(data.clients);
      setEntries(data.entries);
      return true;
    } catch {
      setError("Bu cihaza kaydedilemedi. Depolama dolu veya gizli sekme açık olabilir.");
      return false;
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (authenticated) {
      void run();
    }
  }, [authenticated, run]);

  const selected = clients.find((client) => client.id === selectedId);
  const selectedEntries = entries.filter((entry) => entry.clientId === selectedId);
  const rows = clients
    .map((client) => ({
      client,
      ...totalsOf(entries.filter((entry) => entry.clientId === client.id)),
    }))
    .sort((a, b) => b.due - a.due);
  const totalDue = rows.reduce((sum, row) => sum + Math.max(0, row.due), 0);

  async function addEntry(entry: Entry) {
    // Tarayıcıdan, yer açmak için kayıtları kendiliğinden silmemesini ister.
    void navigator.storage?.persist?.();
    if (await run(() => saveEntry(entry))) {
      setSelectedId(entry.clientId);
      setForm("");
    }
  }

  async function addClient(client: Client) {
    if (await run(() => saveClient(client))) {
      setSelectedId(client.id);
      setForm("");
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-5 print:max-w-none print:p-0">
      <div className="space-y-4 print:hidden">
        <header className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Soral Danışmanlık" className="h-9 w-auto" />
          <p className="text-sm font-semibold text-[#21579f]">Müvekkil masraf takibi</p>
        </header>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>
        )}

        {authenticated === false && <Login onDone={() => void checkSession()} />}

        {authenticated && (
          <>
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Deneme sürümü: kayıtlar yalnızca bu cihazdaki tarayıcıda durur. Fişlerin aslını saklayın.
            </p>

            {selected && (
              <button
                type="button"
                onClick={() => {
                  setSelectedId("");
                  setForm("");
                }}
                className="text-sm font-semibold text-[#21579f]"
              >
                ← Tüm müvekkiller
              </button>
            )}

            {form === "client" && (
              <ClientForm onSave={(client) => void addClient(client)} onCancel={() => setForm("")} />
            )}
            {(form === "masraf" || form === "odeme") && (
              <EntryForm
                key={form}
                type={form}
                clients={clients}
                clientId={selectedId}
                onSave={(entry) => void addEntry(entry)}
                onCancel={() => setForm("")}
              />
            )}

            {!form && (
              <div className="flex flex-wrap gap-2">
                {clients.length > 0 && (
                  <button type="button" onClick={() => setForm("masraf")} className={PRIMARY}>
                    Masraf ekle
                  </button>
                )}
                {clients.length > 0 && (
                  <button type="button" onClick={() => setForm("odeme")} className={SECONDARY}>
                    Ödeme aldım
                  </button>
                )}
                {!selected && (
                  <button
                    type="button"
                    onClick={() => setForm("client")}
                    className={clients.length ? SECONDARY : PRIMARY}
                  >
                    Müvekkil ekle
                  </button>
                )}
              </div>
            )}

            {selected ? (
              <ClientDetail
                client={selected}
                entries={selectedEntries}
                onDeleteEntry={(entry) => {
                  if (window.confirm(`${formatAmount(entry.amount)} tutarındaki kayıt ve fişi silinsin mi?`)) {
                    void run(() => deleteEntry(entry.id));
                  }
                }}
                onDeleteClient={() => {
                  if (window.confirm(`${selected.name} ve tüm kayıtları (${selectedEntries.length}) silinsin mi?`)) {
                    void run(() => deleteClient(selected.id, selectedEntries.map((entry) => entry.id)));
                    setSelectedId("");
                    setForm("");
                  }
                }}
              />
            ) : (
              <>
                <div className={CARD}>
                  <p className="text-sm text-slate-600">Müvekkillerden toplam alacağınız</p>
                  <p className="text-3xl font-bold tabular-nums">{formatAmount(totalDue)}</p>
                </div>
                {rows.length === 0 && (
                  <p className={`${CARD} text-sm text-slate-600`}>
                    Önce bir müvekkil ekleyin, sonra masrafın fişini yükleyin.
                  </p>
                )}
                <ul className="space-y-2">
                  {rows.map(({ client, due }) => (
                    <li key={client.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(client.id);
                          setForm("");
                        }}
                        className={`${CARD} flex w-full items-center justify-between gap-3 text-left hover:border-[#21579f]`}
                      >
                        <span className="min-w-0">
                          <span className="block break-words font-semibold">{client.name}</span>
                          <span className="block text-sm text-slate-600">{client.caseNo}</span>
                        </span>
                        <span className="text-right">
                          <span className="block text-sm text-slate-600">{dueLabel(due)}</span>
                          <span className="block whitespace-nowrap font-bold tabular-nums">
                            {formatAmount(Math.abs(due))}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
      {authenticated && selected && <Statement client={selected} entries={selectedEntries} />}
    </main>
  );
}
