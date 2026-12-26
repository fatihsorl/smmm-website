"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FiChevronLeft, FiChevronRight, FiFileText, FiSearch, FiUpload, FiUserPlus } from "react-icons/fi";
import { formatAmount, messageOf, parseAmount } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, buttonClass, Card, EmptyState, IconButton, Modal, PageHeader, Spinner, TextField } from "@/components/panel/ui";
import { deletePerson, savePerson, saveReceipt, sendReceiptSheet } from "@/components/yonetim/store";
import { useCentered } from "@/components/yonetim/use-centered";
import { addMonths, dutiesAt, monthLabel, MONTHS } from "@/lib/office/rules";
import { receiptKey, type OfficeClient, type OfficeData, type Person } from "@/lib/office/types";

type Row = { id: string; name: string; search: string; client: OfficeClient | null; person: Person | null };

const plain = (amount: number) =>
  (amount / 100).toLocaleString("tr-TR", { minimumFractionDigits: amount % 100 ? 2 : 0, maximumFractionDigits: 2 });
const fold = (value: string) => value.toLocaleLowerCase("tr");

/** Excel hücresi gibi: yazıp çıkınca ya da Enter'a basınca kaydeder, silinirse "kesilmedi" olur. */
function AmountCell({ value, label, wide = false, onSave }: {
  value: number | undefined;
  label: string;
  wide?: boolean;
  onSave: (amount: number | null) => void;
}) {
  const shown = value ? plain(value) : "";
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  function commit() {
    if (draft === null || draft.trim() === shown) {
      setDraft(null);
      setInvalid(false);
      return;
    }
    const amount = draft.trim() ? parseAmount(draft) : null;
    if (draft.trim() && !amount) {
      setInvalid(true);
      return;
    }
    setDraft(null);
    setInvalid(false);
    onSave(amount);
  }

  return (
    <input
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid}
      title={invalid ? "Tutarı rakamla yazın, örneğin 8.500" : undefined}
      value={draft ?? shown}
      placeholder={wide ? "Kesilmedi" : ""}
      onFocus={(event) => { setDraft(shown); event.target.select(); }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        } else if (event.key === "Escape") {
          setDraft(null);
          setInvalid(false);
        }
      }}
      className={`text-right tabular-nums outline-none transition-colors placeholder:text-slate-400 focus:bg-white ${
        wide
          ? "h-10 w-32 rounded-lg border px-3 text-base focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15"
          : "block h-8 w-full px-1 text-[13px] focus:ring-2 focus:ring-inset focus:ring-[#21579f]"
      } ${invalid ? "border-red-500 bg-red-100" : value ? "border-transparent bg-emerald-100 font-medium text-emerald-950" : "border-slate-200 bg-transparent hover:bg-[#21579f]/5"}`}
    />
  );
}

export default function OfficeReceipts({ data, onData, onReload, onOpenClient, onNotice, onFail }: {
  data: OfficeData;
  onData: React.Dispatch<React.SetStateAction<OfficeData | null>>;
  onReload: () => Promise<void>;
  onOpenClient: (id: string) => void;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [month, setMonth] = useState(data.today.slice(0, 7));
  const [layout, setLayout] = useState<"month" | "year">("year");
  const [show, setShow] = useState<"all" | "done" | "none">("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const year = month.slice(0, 4);
  const months = MONTHS.map((_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);

  const strip = useCentered<HTMLDivElement>(month);

  const rows = useMemo<Row[]>(() => [
    ...data.clients
      .filter((client) => !client.endMonth || client.endMonth >= `${year}-01`)
      .map((client) => ({ id: client.id, name: client.name, search: fold([client.name, client.fullName, client.taxNo, client.tckn].join(" ")), client, person: null })),
    ...[...data.people]
      .sort((a, b) => a.name.localeCompare(b.name, "tr"))
      .map((person) => ({ id: person.id, name: person.name, search: fold([person.name, person.taxNo, person.tckn].join(" ")), client: null, person })),
  ], [data.clients, data.people, year]);

  const amountOf = (id: string, value: string) => data.receipts[receiptKey(id, value)];
  const sum = (value: string) => rows.reduce((total, row) => total + (amountOf(row.id, value) ?? 0), 0);
  const count = (value: string) => rows.filter((row) => amountOf(row.id, value)).length;
  const visible = rows.filter((row) =>
    row.search.includes(fold(query.trim())) &&
    (layout === "year" || show === "all" || (show === "done") === Boolean(amountOf(row.id, month))));

  async function save(row: Row, value: string, amount: number | null) {
    const key = receiptKey(row.id, value);
    const before = data.receipts[key];
    const put = (next: number | null | undefined) => onData((current) => {
      if (!current) {
        return current;
      }
      const receipts = { ...current.receipts };
      if (next) {
        receipts[key] = next;
      } else {
        delete receipts[key];
      }
      return { ...current, receipts };
    });
    setError("");
    put(amount);
    try {
      await saveReceipt(row.id, value, amount);
      onNotice(amount ? `${row.name}: ${monthLabel(value)} makbuzu yazıldı` : `${row.name}: ${monthLabel(value)} makbuzu silindi`);
    } catch (cause) {
      // Kaydedilemeyen tutar ekranda yazılı kalmaz.
      put(before);
      onFail(cause);
      setError(`${row.name}, ${monthLabel(value)} kaydedilmedi. ${messageOf(cause)}`);
    }
  }

  async function upload(file: File) {
    setImporting(true);
    setError("");
    try {
      const result = await sendReceiptSheet(file);
      await onReload();
      onNotice(`${result.receipts} makbuz, ${result.people} kişi eklendi`);
      if (result.different.length) {
        setError(`Excel’deki tutar farklı, paneldeki korundu: ${result.different.join("; ")}`);
      }
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    } finally {
      setImporting(false);
    }
  }

  const nameCell = (row: Row, dense = false) => (
    <button
      type="button"
      onClick={() => (row.client ? onOpenClient(row.id) : setEditing(row.person))}
      title={[row.name, row.person?.note].filter(Boolean).join(", ")}
      className={`block w-full min-w-0 px-2 text-left hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] ${dense ? "h-8" : "min-h-10"}`}
    >
      <span className={`block truncate ${dense ? "text-[13px] font-medium" : "text-sm font-semibold"}`}>{row.name}</span>
      {row.person?.note && !dense ? <span className="block truncate text-xs font-normal text-slate-500">{row.person.note}</span> : null}
    </button>
  );
  const returnLabel = (row: Row) => {
    if (!row.client) {
      return "";
    }
    // Makbuzun girdiği muhtasar, makbuz ayından sonra verilen ilk muhtasardır.
    const type = dutiesAt(row.client, addMonths(month, 1))?.muhtasar;
    let filing = addMonths(month, 1);
    while (type === "uc" && ![1, 4, 7, 10].includes(Number(filing.slice(5)))) {
      filing = addMonths(filing, 1);
    }
    return type === "aylik" || type === "uc" ? `${monthLabel(filing)} muhtasarı` : "";
  };

  return (
    <>
      <PageHeader
        title="E-SMM"
        description="Kestiğiniz makbuzu o ayın kutusuna yazın. Boş kutu, makbuz kesilmedi demek."
        actions={
          <>
            <Button icon={FiUserPlus} variant="outline" onClick={() => setEditing({ id: "", name: "", taxNo: "", tckn: "", note: "" })}>Kişi ekle</Button>
            <label className={`${buttonClass("neutral")} cursor-pointer focus-within:ring-4 focus-within:ring-[#21579f]/25`}>
              {importing ? <Spinner /> : <FiUpload className="h-4 w-4" aria-hidden />}
              Excel’den aktar
              <input
                type="file"
                accept=".xlsx"
                disabled={importing}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) {
                    void upload(file);
                  }
                }}
              />
            </label>
          </>
        }
      />
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}

      <Card className="mb-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
          <div>
            <h2 className="text-lg font-semibold">{monthLabel(month)}</h2>
            <p className="text-sm text-slate-600">
              {count(month) ? `${count(month)} makbuz, toplam ${formatAmount(sum(month))}` : "Bu ay henüz makbuz kesilmedi"}
            </p>
          </div>
          <div className="flex items-center">
            <IconButton icon={FiChevronLeft} label="Önceki yıl" onClick={() => setMonth(addMonths(month, -12))} />
            <span className="w-12 text-center text-sm font-semibold tabular-nums">{year}</span>
            <IconButton icon={FiChevronRight} label="Sonraki yıl" onClick={() => setMonth(addMonths(month, 12))} />
          </div>
        </div>
        <div ref={strip} className="flex gap-1.5 overflow-x-auto p-3 [scrollbar-width:thin] sm:p-4 lg:grid lg:grid-cols-12">
          {months.map((value, index) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === month}
              data-selected={value === month}
              onClick={() => setMonth(value)}
              className={`w-24 shrink-0 rounded-xl px-2.5 py-2 text-left lg:px-2 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 lg:w-auto ${
                value === month ? "bg-[#0f2a4d] text-white" : "bg-slate-50 hover:bg-[#21579f]/10"
              }`}
            >
              <span className="block text-sm font-semibold">{MONTHS[index]}</span>
              <span className="block text-xs opacity-75">{count(value) ? `${count(value)} makbuz` : "Kesilmedi"}</span>
            </button>
          ))}
        </div>
      </Card>

      <div className="mb-3 flex flex-col gap-2 lg:flex-row">
        <label className="group relative flex-1">
          <span className="sr-only">Ara</span>
          <FiSearch className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ad veya vergi no ara" className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-base outline-none transition focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm" />
        </label>
        {layout === "month" ? (
          <Segments id="receipt-show" value={show} onChange={setShow} options={[["all", "Hepsi"], ["done", "Kesilenler"], ["none", "Kesilmeyenler"]]} />
        ) : null}
        <Segments id="receipt-layout" value={layout} onChange={setLayout} options={[["year", "Yıl tablosu"], ["month", "Ay listesi"]]} />
      </div>

      <section className="rounded-lg border border-slate-300 bg-white">
        {visible.length === 0 ? (
          <EmptyState
            icon={FiFileText}
            title={query ? "Kimse bulunamadı" : show === "done" ? "Bu ay makbuz kesilmedi" : show === "none" ? "Bu ay herkese kesildi" : "Liste boş"}
            description={query ? "Farklı bir ad ya da numara yazın." : show === "all" ? "Mükellef ekleyince burada da görünür." : "Başka bir ay seçin ya da Hepsi’ne basın."}
          />
        ) : layout === "month" ? (
          <ul className="divide-y divide-slate-100">
            {visible.map((row) => (
              <li key={row.id} className="flex items-center gap-3 px-2 py-1 sm:px-3">
                <div className="min-w-0 flex-1">{nameCell(row)}</div>
                <span className="hidden w-48 text-sm text-slate-500 md:block">{amountOf(row.id, month) ? returnLabel(row) : ""}</span>
                <AmountCell wide value={amountOf(row.id, month)} label={`${row.name}, ${monthLabel(month)} makbuzu`} onSave={(amount) => void save(row, month, amount)} />
              </li>
            ))}
          </ul>
        ) : (
          <TableScroll className="max-h-[75vh] overflow-auto rounded-[7px]">
            <table className="w-full min-w-[850px] table-fixed border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr className="text-left">
                  <th scope="col" className="sticky left-0 top-0 z-20 w-32 border-b border-r border-slate-300 bg-slate-100 px-2 py-2 font-medium">Unvan</th>
                  {months.map((value, index) => (
                    <th key={value} scope="col" className={`sticky top-0 z-10 border-b border-r border-slate-300 py-2 text-center font-medium ${value === month ? "bg-[#0f2a4d] text-white" : "bg-slate-100"}`}>{MONTHS[index]}</th>
                  ))}
                  <th scope="col" className="sticky top-0 z-10 w-20 border-b border-slate-300 bg-slate-100 px-2 py-2 text-right font-medium">Toplam</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="sticky left-0 z-10 border-b border-r border-slate-200 bg-white text-left">{nameCell(row, true)}</th>
                    {months.map((value) => (
                      <td key={value} className={`border-b border-r border-slate-200 p-0 ${value === month ? "bg-[#0f2a4d]/[0.06]" : ""}`}>
                        <AmountCell value={amountOf(row.id, value)} label={`${row.name}, ${monthLabel(value)} makbuzu`} onSave={(amount) => void save(row, value, amount)} />
                      </td>
                    ))}
                    <td className="border-b border-slate-200 px-2 text-right font-semibold tabular-nums">
                      {plain(months.reduce((total, value) => total + (amountOf(row.id, value) ?? 0), 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="sticky bottom-0 left-0 z-20 border-r border-slate-300 bg-slate-100 px-2 py-2 text-left font-semibold">Toplam</th>
                  {months.map((value) => <td key={value} className="sticky bottom-0 border-r border-slate-300 bg-slate-100 px-1 text-right text-xs font-semibold tabular-nums">{plain(sum(value))}</td>)}
                  <td className="sticky bottom-0 bg-slate-100 px-2 text-right text-xs font-semibold tabular-nums">{plain(months.reduce((total, value) => total + sum(value), 0))}</td>
                </tr>
              </tfoot>
            </table>
          </TableScroll>
        )}
      </section>
      <p className="mt-4 text-sm text-slate-600">Kesilen makbuz, mükellefin kartında muhtasarın altında da yazar.</p>

      {createPortal(
        <AnimatePresence>
          {editing ? (
            <PersonForm
              key="person"
              person={editing}
              removable={Boolean(editing.id) && !Object.keys(data.receipts).some((key) => key.startsWith(`${editing.id}|`))}
              onClose={() => setEditing(null)}
              onFail={onFail}
              onDone={(message) => { setEditing(null); onNotice(message); void onReload(); }}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function Segments<Value extends string>({ id, value, options, onChange }: {
  id: string;
  value: Value;
  options: Array<[Value, string]>;
  onChange: (value: Value) => void;
}) {
  return (
    <div className="flex rounded-xl border border-slate-200 bg-white p-1" role="group">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className={`relative min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${key === value ? "text-white" : "text-slate-600 hover:text-[#21579f]"}`}
        >
          {key === value ? <motion.span layoutId={id} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-lg bg-[#21579f]" /> : null}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  );
}

function PersonForm({ person, removable, onClose, onDone, onFail }: {
  person: Person;
  removable: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [form, setForm] = useState(person);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = (key: "name" | "taxNo" | "tckn" | "note") => ({
    value: form[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value }),
  });
  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      onDone(message);
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
      setBusy(false);
    }
  }
  return (
    <Modal title={person.id ? "Kişiyi düzenle" : "Kişi ekle"} description="Beyannamesi takip edilmeyen ama makbuz kesilen kişiler için." onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => savePerson({ ...form, id: form.id || crypto.randomUUID() }), person.id ? "Kişi güncellendi" : "Kişi eklendi");
        }}
      >
        <TextField label="Ad veya unvan" placeholder="Makbuz kesilen kişi" required maxLength={80} {...field("name")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="TC kimlik numarası" optional placeholder="11 hane" inputMode="numeric" maxLength={11} {...field("tckn")} />
          <TextField label="Vergi numarası" optional placeholder="10 hane" inputMode="numeric" maxLength={10} {...field("taxNo")} />
        </div>
        <TextField label="Not" optional placeholder="Örneğin 8. ay" maxLength={200} {...field("note")} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-12 w-full text-base">{person.id ? "Değişiklikleri kaydet" : "Kişiyi ekle"}</Button>
        {removable ? (
          <Button variant="neutral" disabled={busy} className="w-full" onClick={() => void run(() => deletePerson(person.id), "Kişi listeden çıkarıldı")}>Listeden çıkar</Button>
        ) : null}
      </form>
    </Modal>
  );
}
