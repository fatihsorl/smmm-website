"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiCalendar, FiChevronLeft, FiChevronRight, FiCreditCard, FiEdit2, FiSearch, FiTrash2, FiX } from "react-icons/fi";
import { formatAmount, formatDate, messageOf, parseAmount } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, Card, EmptyState, IconButton, Modal, PageHeader, SelectField, Spinner, StatTile, TextField } from "@/components/panel/ui";
import { deleteEntry, matches, saveAccount, saveCell, saveEntry, saveLedgerFees, startAccounts } from "@/components/yonetim/store";
import { useCari, useSubmit, type FormProps, type Row } from "@/components/yonetim/use-cari";
import { feeAt, isLate, type Account, type Entry } from "@/lib/office/cari";
import { addMonths, dutiesAt, monthLabel, MONTHS } from "@/lib/office/rules";
import type { OfficeClient, OfficeData } from "@/lib/office/types";

type Dialog =
  | { type: "start" }
  | { type: "ledger" }
  | { type: "delete"; entry: Entry };

const TABS = [["odeme", "Ödeme al"], ["borc", "Ek borç"], ["dokum", "Döküm"], ["ayar", "Ayarlar"]] as const;
type Panel = { id: string; tab: (typeof TABS)[number][0] };

const plain = (amount: number) =>
  (amount / 100).toLocaleString("tr-TR", { minimumFractionDigits: amount % 100 ? 2 : 0, maximumFractionDigits: 2 });
const isZero = (text: string) => /^[0,.\s]*$/.test(text);
const toText = (amount: number) => (amount ? (amount / 100).toFixed(2).replace(".", ",") : "");

function statusOf({ statement }: Row) {
  if (statement.unpaid.length) {
    const shown = statement.unpaid.slice(0, 2).join(", ");
    return `${shown}${statement.unpaid.length > 2 ? ` ve ${statement.unpaid.length - 2} kalem daha` : ""} ödenmedi`;
  }
  return statement.balance > 0 ? "Yalnızca bu ayın borcu var" : statement.balance < 0 ? "Fazla ödeme var" : "Borcu yok";
}

function MonthSelect({ label, hint, value, today, onChange }: {
  label: string; hint?: string; value: string; today: string; onChange: (month: string) => void;
}) {
  const months = Array.from({ length: 26 }, (_, index) => addMonths(today.slice(0, 7), 1 - index));
  return (
    <SelectField label={label} hint={hint} icon={FiCalendar} value={value} onChange={(event) => onChange(event.target.value)}>
      {(months.includes(value) ? months : [value, ...months]).map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
    </SelectField>
  );
}

export default function OfficeCari({ data, onReload, onNotice, onFail }: {
  data: OfficeData;
  onReload: () => Promise<void>;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const { cari, setCari, error, setError, load, rows } = useCari(data, onFail);
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [year, setYear] = useState(data.today.slice(0, 4));

  if (!cari) {
    return error ? (
      <Card><EmptyState icon={FiCreditCard} title="Cari hesap açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : (
      <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>
    );
  }

  const waiting = data.clients.filter((client) => !client.endMonth && !rows.some((row) => row.client.id === client.id));
  const debt = rows.reduce((total, row) => total + Math.max(0, row.statement.balance), 0);
  const collected = cari.entries
    .filter((entry) => entry.kind === "odeme" && entry.date.startsWith(data.today.slice(0, 7)))
    .reduce((total, entry) => total + entry.amount, 0);
  const late = rows.filter((row) => isLate(row.statement));
  const visible = rows.filter((row) => matches(row.client, query));
  const close = () => setDialog(null);
  const current = data.today.slice(0, 7);
  const months = MONTHS.map((_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
  const done = (message: string) => {
    setDialog(null);
    onNotice(message);
    void load();
  };
  const open = panel ? data.clients.find((client) => client.id === panel.id) : undefined;

  /** Hücre önce ekranda değişir, kaydedilemezse gerçek hali yeniden okunur. */
  async function write({ client, account }: Row, key: string, typed: number | null) {
    let amount = typed;
    if (key >= account.startMonth && key.length === 7 && (!client.endMonth || key <= client.endMonth)) {
      // Ücreti kendiliğinden yazılan ay: silinirse 0 kalır, ücretin aynısı yazılırsa elle kayda gerek yoktur.
      amount = typed === feeAt(account.fees, key) ? null : typed ?? 0;
    }
    const change = (from: Record<string, number>) => {
      const next = { ...from };
      delete next[key];
      return amount === null ? next : { ...next, [key]: amount };
    };
    setCari((value) => value && ({
      ...value,
      accounts: value.accounts.map((item) => item.clientId !== client.id ? item : key === "acilis"
        ? { ...item, opening: amount ?? 0 }
        : key.length === 4 ? { ...item, ledgers: change(item.ledgers) } : { ...item, past: change(item.past) }),
    }));
    try {
      await saveCell(client.id, key, amount);
      setError("");
      if (key === current.slice(0, 4)) {
        // Bu yılın e-Defter tutarı mükellefin yıllık ücretine de yazıldı.
        void onReload();
      }
    } catch (cause) {
      onFail(cause);
      await load();
      setError(`${client.name}: tutar kaydedilemedi. ${messageOf(cause)}`);
    }
  }

  const cell = (row: Row, key: string, name: string, suggest: number) => (
    <CariCell value={row.statement.cells[key]} now={key === current} suggest={suggest} label={`${row.client.name}, ${name}`} onSave={(amount) => void write(row, key, amount)} />
  );
  const sum = (key: string) => plain(visible.reduce((total, row) => total + (row.statement.cells[key]?.amount ?? 0), 0));
  const TD = "border-b border-r border-slate-200 p-0";
  const TH = "sticky top-0 z-10 border-b border-r border-slate-300 bg-slate-100 px-0.5 py-2 text-center font-medium";
  const TF = "sticky bottom-0 border-r border-slate-300 bg-slate-100 px-0.5 py-2 text-right text-[11px] font-semibold tabular-nums @5xl:text-xs";

  return (
    <div className={open ? "transition-[padding] duration-300 min-[1366px]:pr-[360px]" : "transition-[padding] duration-300"}>
      <PageHeader
        title="Cari Hesap"
        description="Tutarı doğrudan tabloya yazın. Boş aya tıklayıp Enter'a basınca aylık ücret yazılır."
        actions={<Button variant="outline" icon={FiEdit2} onClick={() => setDialog({ type: "ledger" })}>e-Defter ücretleri</Button>}
      />
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      {rows.length ? (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <StatTile label="Toplam alacağınız" value={formatAmount(debt)} />
            <StatTile label="Bu ay alınan ödeme" value={formatAmount(collected)} />
            <StatTile label="2 ay ve üzeri geciken" value={`${late.length} mükellef`} />
          </div>
          <section className="@container isolate rounded-lg border border-slate-300 bg-white">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-300 p-2">
              <label className="group relative min-w-48 flex-1">
                <span className="sr-only">Mükellef ara</span>
                <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mükellef adı veya vergi no ara" className="h-10 w-full rounded-lg bg-slate-50 pl-9 pr-3 text-base outline-none transition focus:bg-white focus:ring-2 focus:ring-[#21579f] sm:text-sm" />
              </label>
              <ul className="flex gap-3 text-xs text-slate-600">
                {[["bg-red-200", "Ödenmedi"], ["bg-amber-200", "Bu ay ya da yarım"], ["bg-emerald-200", "Ödendi"]].map(([color, text]) => (
                  <li key={text} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-sm ${color}`} aria-hidden />{text}</li>
                ))}
              </ul>
              <div className="flex items-center">
                <IconButton icon={FiChevronLeft} label="Önceki yıl" disabled={year <= "2015"} onClick={() => setYear(String(Number(year) - 1))} />
                <span className="w-12 text-center font-semibold tabular-nums">{year}</span>
                <IconButton icon={FiChevronRight} label="Sonraki yıl" disabled={year >= current.slice(0, 4)} onClick={() => setYear(String(Number(year) + 1))} />
              </div>
            </div>
            <TableScroll className="max-h-[75vh] overflow-auto rounded-b-[7px]">
              <table className="w-full min-w-[850px] table-fixed border-separate border-spacing-0 text-xs @5xl:text-[13px]">
                <thead>
                  <tr>
                    <th scope="col" className={`${TH} left-0 z-20 w-[100px] px-2 text-left @5xl:w-36`}>Mükellef</th>
                    <th scope="col" className={`${TH} w-[54px] @5xl:w-20`}>Açılış bakiyesi</th>
                    {months.map((month, index) => <th key={month} scope="col" className={`${TH} ${month === current ? "!bg-[#0f2a4d] text-white" : ""}`}><abbr title={MONTHS[index]} className="no-underline @5xl:hidden">{MONTHS[index].slice(0, 3)}</abbr><span className="hidden @5xl:inline">{MONTHS[index]}</span></th>)}
                    <th scope="col" className={`${TH} w-[50px] @5xl:w-[72px]`}>e-Defter {year}</th>
                    <th scope="col" className={`${TH} w-[56px] @5xl:w-20`}>Kalan borç</th>
                    <th scope="col" className={`${TH} w-[50px] border-r-0 @5xl:w-[76px]`}><span className="sr-only">İşlemler</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const { client, account, statement } = row;
                    const active = panel?.id === client.id;
                    const ground = active ? "bg-[#e8effa]" : "bg-white";
                    return (
                      <tr key={client.id}>
                        <th scope="row" className={`${TD} sticky left-0 z-10 text-left ${ground}`}>
                          <button type="button" title={statusOf(row)} onClick={() => setPanel({ id: client.id, tab: "ayar" })} className="block min-h-9 w-full break-words px-2 py-1 text-left font-medium hover:text-[#21579f] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">{client.name}</button>
                        </th>
                        <td className={TD}>{cell(row, "acilis", "açılış bakiyesi", 0)}</td>
                        {months.map((month) => (
                          <td key={month} className={`${TD} ${month > current ? "bg-slate-50" : ""}`}>
                            {month > current ? null : cell(row, month, monthLabel(month), feeAt(account.fees, month))}
                          </td>
                        ))}
                        <td className={TD}>{cell(row, year, `${year} e-Defter ücreti`, client.ledgerFee ?? 0)}</td>
                        <td className={`${TD} px-1 text-right font-semibold tabular-nums ${ground} ${isLate(statement) ? "text-red-700" : statement.balance <= 0 ? "text-emerald-700" : ""}`} title={statement.balance < 0 ? "Fazla ödeme" : undefined}>
                          {plain(Math.abs(statement.balance))}{statement.balance < 0 ? <span className="block text-[11px] font-normal leading-tight">fazla ödeme</span> : null}
                        </td>
                        <td className={`${TD} border-r-0 text-center ${ground}`}>
                          <button type="button" aria-label={`${client.name}: ödeme al`} onClick={() => setPanel({ id: client.id, tab: "odeme" })} className="h-9 w-full font-medium text-[#21579f] hover:bg-[#21579f]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]"><span className="@5xl:hidden">Ödeme</span><span className="hidden @5xl:inline">Ödeme al</span></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" className={`${TF} left-0 z-20 !text-left`}>Toplam</th>
                    {["acilis", ...months, year].map((key) => <td key={key} className={TF}>{sum(key)}</td>)}
                    <td className={`${TF}`}>{plain(visible.reduce((total, row) => total + Math.max(0, row.statement.balance), 0))}</td>
                    <td className={`${TF} border-r-0`} />
                  </tr>
                </tfoot>
              </table>
            </TableScroll>
            {visible.length ? null : <EmptyState icon={FiCreditCard} title="Mükellef bulunamadı" description="Farklı bir ad ya da vergi no yazın." />}
          </section>
        </>
      ) : (
        <Card>
          <EmptyState
            icon={FiCreditCard}
            title="Ücret takibi henüz başlamadı"
            description="Başlangıç ayını seçin; mükellef kartındaki aylık ücretler o aydan itibaren borç yazılsın."
            action={<Button onClick={() => setDialog({ type: "start" })}>Takibi başlat</Button>}
          />
        </Card>
      )}

      {rows.length && waiting.length ? (
        <Card className="mt-5 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Takibi başlamayan {waiting.length} mükellef</h2>
            {waiting.some((client) => client.fee) ? <Button variant="outline" onClick={() => setDialog({ type: "start" })}>Topluca başlat</Button> : null}
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {waiting.map((client) => (
              <li key={client.id}>
                <button type="button" onClick={() => setPanel({ id: client.id, tab: "ayar" })} className="min-h-10 rounded-lg bg-slate-100 px-3 text-sm transition hover:bg-[#21579f]/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25">
                  {client.name}{client.fee ? "" : ", ücret yazılmamış"}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {createPortal(
        <AnimatePresence>
          {open && panel ? (
            <SidePanel
              key="panel"
              client={open}
              row={rows.find((row) => row.client.id === open.id)}
              panel={panel}
              onPanel={setPanel}
              today={data.today}
              onClose={() => setPanel(null)}
              onFail={onFail}
              onDialog={setDialog}
              onDone={(message) => { onNotice(`${open.name}: ${message}`); void load(); void onReload(); }}
            />
          ) : null}
          {dialog?.type === "start" ? (
            <StartForm key="start" clients={waiting} today={data.today} onClose={close} onFail={onFail} onDone={(count) => done(`${count} mükellefin takibi başladı`)} />
          ) : null}
          {dialog?.type === "ledger" ? (
            <LedgerFeesForm key="ledger" clients={data.clients} today={data.today} onClose={close} onFail={onFail} onDone={() => { done("e-Defter ücretleri kaydedildi"); void onReload(); }} />
          ) : null}
          {dialog?.type === "delete" ? (
            <Confirm
              key="delete"
              title={dialog.entry.kind === "odeme" ? "Ödeme silinsin mi?" : "Ek borç silinsin mi?"}
              description={`${formatDate(dialog.entry.date)}, ${formatAmount(dialog.entry.amount)}. Bakiye yeniden hesaplanır.`}
              onClose={close}
              onFail={onFail}
              action={() => deleteEntry(dialog.entry.id)}
              onDone={() => done("Kayıt silindi")}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

/** Excel hücresi gibi: yazıp çıkınca kaydeder, Enter sağdaki hücreye geçer, silinirse borç kalkar. */
function CariCell({ value, now, suggest, label, onSave }: {
  value: { amount: number; rest: number } | undefined; now: boolean; suggest: number; label: string; onSave: (amount: number | null) => void;
}) {
  const shown = value ? plain(value.amount) : "";
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  /** Önerilen ücret yalnızca Enter'a basılırsa ya da üzerine yazılırsa kaydedilir. */
  const accepted = useRef(false);

  /** Tutar seçili gelir ki yazılan, eskisinin yanına eklenmesin; tıklamanın bırakılması seçimi bozmasın. */
  const input = useRef<HTMLInputElement>(null);
  const fresh = useRef(false);
  const editing = draft !== null;
  useLayoutEffect(() => {
    if (editing) {
      input.current?.select();
    }
  }, [editing]);

  function commit() {
    const text = draft?.trim() ?? "";
    if (draft === null || text === shown || !accepted.current) {
      setDraft(null);
      setInvalid(false);
      return;
    }
    const amount = isZero(text) ? null : parseAmount(text);
    if (!isZero(text) && !amount) {
      setInvalid(true);
      return;
    }
    setDraft(null);
    setInvalid(false);
    if ((amount ?? 0) !== (value?.amount ?? 0)) {
      onSave(amount);
    }
  }

  function move(from: HTMLInputElement, key: string) {
    const row = from.closest("tr");
    const inputs = (line: Element | null | undefined) => [...(line?.querySelectorAll("input") ?? [])];
    const at = inputs(row).indexOf(from);
    const next = key === "Enter" ? inputs(row)[at + 1] : inputs(key === "ArrowUp" ? row?.previousElementSibling : row?.nextElementSibling)[at];
    if (next) {
      next.focus();
    } else if (key === "Enter") {
      from.blur();
    }
  }

  const tone = !value ? "hover:bg-[#21579f]/5"
    : !value.rest ? "bg-emerald-100 text-emerald-950"
      : now || value.rest < value.amount ? "bg-amber-100 text-amber-950" : "bg-red-100 text-red-900";
  return (
    <input
      ref={input}
      inputMode="decimal"
      enterKeyHint="next"
      aria-label={label}
      aria-invalid={invalid}
      title={invalid ? "Tutarı rakamla yazın, örneğin 8.500" : value && value.rest && value.rest < value.amount ? `Kalan ${formatAmount(value.rest)}` : undefined}
      value={draft ?? shown}
      onFocus={() => {
        fresh.current = true;
        if (!invalid) {
          accepted.current = false;
          setDraft(shown || (suggest ? plain(suggest) : ""));
        }
      }}
      onMouseUp={(event) => {
        if (fresh.current && !accepted.current) {
          event.currentTarget.select();
        }
        fresh.current = false;
      }}
      onChange={(event) => { accepted.current = true; setDraft(event.target.value); }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          accepted.current = true;
        }
        if (["Enter", "ArrowUp", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          move(event.currentTarget, event.key);
        } else if (event.key === "Escape") {
          setDraft(null);
          setInvalid(false);
        }
      }}
      className={`block h-9 w-full px-0.5 text-right text-xs tracking-tight @5xl:px-1 @5xl:text-[13px] @5xl:tracking-normal tabular-nums outline-none transition-colors focus:bg-white focus:text-[#102033] focus:ring-2 focus:ring-inset focus:ring-[#21579f] ${invalid ? "bg-red-200 ring-2 ring-inset ring-red-600" : tone}`}
    />
  );
}

/** Sağda açık duran bölüm; her iş kendi sekmesinde. Kaydedince kapanmaz, tablo kullanılmaya devam eder. */
function SidePanel({ client, row, panel, today, onPanel, onClose, onFail, onDialog, onDone }: FormProps & {
  client: OfficeClient; row: Row | undefined; panel: Panel; today: string;
  onPanel: (panel: Panel) => void; onDialog: (dialog: Dialog) => void; onDone: (message: string) => void;
}) {
  const statement = row?.statement;
  const tab = row ? panel.tab : "ayar";
  return (
    <motion.aside
      aria-label={`${client.name} hesabı`}
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
      className="fixed inset-y-0 right-0 z-30 w-full overflow-y-auto overscroll-contain border-l border-slate-300 bg-white text-[#102033] shadow-2xl [scrollbar-width:thin] sm:w-[384px]"
    >
      <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-5 pt-4">
        <div className="flex items-start justify-between gap-3 pb-3">
          <div className="min-w-0">
            <h2 className="break-words text-lg font-semibold">{client.name}</h2>
            {statement ? (
              <p className="text-sm text-slate-600">
                <span className="font-semibold tabular-nums text-[#102033]">{formatAmount(Math.abs(statement.balance))}</span> {statement.balance < 0 ? "fazla ödeme" : "kalan borç"}
              </p>
            ) : <p className="text-sm text-slate-600">Takip henüz başlamadı</p>}
          </div>
          <IconButton icon={FiX} label="Paneli kapat" onClick={onClose} />
        </div>
        {row ? (
          <div className="flex" role="tablist" aria-label="Hesap bölümleri">
            {TABS.map(([key, text]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => onPanel({ id: client.id, tab: key })} className={`min-h-10 flex-1 whitespace-nowrap border-b-2 px-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] ${tab === key ? "border-[#21579f] text-[#21579f]" : "border-transparent text-slate-600 hover:text-[#21579f]"}`}>{text}</button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="px-5 py-5">
        {tab === "ayar" || !row || !statement ? (
          <AccountForm
            key={JSON.stringify([client.id, client.ledgerFee, row?.account.startMonth, row?.account.opening, row?.account.fees])}
            client={client}
            account={row?.account ?? null}
            today={today}
            onFail={onFail}
            onDone={() => onDone("ayarlar kaydedildi")}
          />
        ) : tab !== "dokum" ? (
          <EntryForm key={`${client.id}|${tab}`} row={row} kind={tab} panel={panel} today={today} onFail={onFail} onDone={onDone} />
        ) : statement.lines.length ? (
          <>
            <p className="mb-2 text-sm text-slate-600">{statusOf(row)}</p>
            <ul className="divide-y divide-slate-100 border-t border-slate-200">
              {[...statement.lines].reverse().map((line) => (
                <li key={line.key} className="flex min-h-12 items-center gap-2 py-1.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{line.label}</span>
                    <span className="block text-xs text-slate-500">{formatDate(line.date)}, {line.balance < 0 ? "fazla ödeme" : "kalan borç"} {formatAmount(Math.abs(line.balance))}</span>
                  </span>
                  <span className={`shrink-0 font-semibold tabular-nums ${line.credit ? "text-emerald-700" : ""}`}>
                    {line.credit ? `${formatAmount(line.credit)} alındı` : formatAmount(line.debit)}
                  </span>
                  {line.entry ? <IconButton icon={FiTrash2} tone="danger" label={`${line.label} kaydını sil`} onClick={() => onDialog({ type: "delete", entry: line.entry as Entry })} /> : null}
                </li>
              ))}
            </ul>
          </>
        ) : <p className="text-sm text-slate-600">Henüz borç ya da ödeme yok.</p>}
      </div>
    </motion.aside>
  );
}

function StartForm({ clients, today, onDone, onClose, onFail }: FormProps & { clients: OfficeClient[]; today: string; onDone: (count: number) => void }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const { busy, error, run } = useSubmit(onFail);
  const ready = clients.filter((client) => client.fee);
  const missing = clients.filter((client) => !client.fee);
  return (
    <Modal title="Ücret takibini başlat" description={`Aylık ücreti yazılı ${ready.length} mükellef için hesap açılır.`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => startAccounts(ready.map((client) => client.id), month), () => onDone(ready.length));
        }}
      >
        <MonthSelect label="İlk borç yazılacak ay" hint="Önceki aylardan kalan borcu sonra tabloda açılış bakiyesine yazabilirsiniz." value={month} today={today} onChange={setMonth} />
        {missing.length ? <Alert tone="info">Ücreti yazılmadığı için atlanacak: {missing.map((client) => client.name).join(", ")}</Alert> : null}
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} disabled={!ready.length} className="h-12 w-full text-base">Takibi başlat</Button>
      </form>
    </Modal>
  );
}

function AccountForm({ client, account, today, onDone, onFail }: Pick<FormProps, "onFail"> & {
  client: OfficeClient; account: Account | null; today: string; onDone: () => void;
}) {
  const current = today.slice(0, 7);
  const lastFee = account?.fees.at(-1);
  const [startMonth, setStartMonth] = useState(account?.startMonth ?? current);
  const [opening, setOpening] = useState(toText(account?.opening ?? 0));
  const [fee, setFee] = useState(toText(lastFee?.amount ?? client.fee ?? 0));
  const [ledgerFee, setLedgerFee] = useState(toText(client.ledgerFee ?? 0));
  const [feeFrom, setFeeFrom] = useState(current);
  const { busy, error, setError, run } = useSubmit(onFail);
  const changed = Boolean(lastFee) && parseAmount(fee) !== lastFee?.amount;

  function submit() {
    const amount = parseAmount(fee);
    const debt = isZero(opening) ? 0 : parseAmount(opening);
    const ledger = isZero(ledgerFee) ? null : parseAmount(ledgerFee);
    if (!amount || debt === null || (!isZero(ledgerFee) && !ledger)) {
      setError(`${!amount ? "Aylık ücreti" : debt === null ? "Açılış bakiyesini" : "e-Defter ücretini"} rakamla yazın, örneğin 8.500`);
      return;
    }
    // Ücret aynıysa başlangıç ayı da aynı kalır, geçmiş ücretler değişmez.
    const from = !lastFee ? startMonth : changed ? feeFrom : lastFee.from;
    void run(() => saveAccount({ clientId: client.id, startMonth, opening: debt, fee: amount, feeFrom: from, remind: account?.remind ?? true, ledgerFee: ledger }), onDone);
  }

  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <TextField label="Açılış bakiyesi" optional placeholder="0,00" suffix="TL" inputMode="decimal" hint="Eski borcun toplamı. Ay ay yazdığınız borcu buraya eklemeyin." value={opening} onChange={(event) => setOpening(event.target.value)} />
      <TextField label="Aylık ücret" placeholder="0,00" suffix="TL" inputMode="decimal" value={fee} onChange={(event) => setFee(event.target.value)} />
      {changed ? <MonthSelect label="Yeni ücretin ilk ayı" value={feeFrom} today={today} onChange={setFeeFrom} /> : null}
      <TextField label="Yıllık e-Defter ücreti" optional placeholder="0,00" suffix="TL" inputMode="decimal" value={ledgerFee} onChange={(event) => setLedgerFee(event.target.value)} />
      <MonthSelect label="Takibin başladığı ay" hint="Aylık ücret bu aydan itibaren kendiliğinden borç yazılır." value={startMonth} today={today} onChange={setStartMonth} />
      {error ? <Alert tone="err">{error}</Alert> : null}
      <Button type="submit" busy={busy} className="w-full">{account ? "Ayarları kaydet" : "Takibi başlat"}</Button>
    </form>
  );
}

function EntryForm({ row, kind, panel, today, onDone, onFail }: Pick<FormProps, "onFail"> & {
  row: Row; kind: Entry["kind"]; panel: Panel; today: string; onDone: (message: string) => void;
}) {
  const payment = kind === "odeme";
  // Kimlik kayıttan sonra yenilenir; bağlantı kopup yeniden denenirse kayıt ikilenmez.
  const [id, setId] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [target, setTarget] = useState("");
  const { cells, balance } = row.statement;
  const ledgers = Object.keys(cells).filter((key) => key.length === 4 && cells[key].rest).sort();
  // Seçilen e-Defter ödenince seçim kendiliğinden düşer.
  const year = payment && ledgers.includes(target) ? target : "";
  const ledgerRest = ledgers.reduce((total, key) => total + cells[key].rest, 0);
  const owed = !payment ? 0 : year ? cells[year].rest : Math.max(0, balance - ledgerRest) || Math.max(0, balance);
  const { busy, error, setError, run } = useSubmit(onFail);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (panel.tab === "odeme") {
      form.current?.querySelector<HTMLInputElement>("input:not([type=radio])")?.focus({ preventScroll: true });
    }
  }, [panel]);

  return (
    <form
      ref={form}
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const value = parseAmount(amount);
        if (!value) {
          setError("Tutarı rakamla yazın, örneğin 8.500");
          return;
        }
        void run(() => saveEntry({ id, clientId: row.client.id, kind, date, amount: value, note: note.trim(), target: year }), () => {
          setId(crypto.randomUUID());
          setAmount("");
          setNote("");
          setTarget("");
          onDone(`${formatAmount(value)} ${year ? "e-Defter ödemesi alındı" : payment ? "ödeme alındı" : "borç yazıldı"}`);
        });
      }}
    >
      {payment ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Ödeme ne için?</legend>
          <div className="overflow-hidden rounded-lg border border-slate-300">
            {["", ...new Set([...ledgers, today.slice(0, 4)])].map((key) => (
              <label key={key} className={`flex min-h-10 items-center gap-3 border-b border-slate-200 px-3 text-sm last:border-b-0 ${key === year ? "bg-[#21579f]/10 font-medium" : key && !ledgers.includes(key) ? "text-slate-500" : "cursor-pointer hover:bg-[#21579f]/5"}`}>
                <input type="radio" name="hedef" disabled={Boolean(key) && !ledgers.includes(key)} checked={key === year} onChange={() => { setTarget(key); setAmount(key ? toText(cells[key].rest) : ""); }} className="h-4 w-4 accent-[#21579f]" />
                <span className="flex-1">{key ? `${key} e-Defter ücreti` : "Muhasebe ücreti"}</span>
                {key ? <span className="tabular-nums">{ledgers.includes(key) ? plain(cells[key].rest) : cells[key] ? "Ödendi" : "Ücreti yazılmamış"}</span> : null}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <TextField label="Tutar" required placeholder={toText(owed) || "0,00"} suffix="TL" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
      <TextField label="Tarih" type="date" required max={today} value={date} onChange={(event) => setDate(event.target.value)} />
      <TextField label={payment ? "Not" : "Açıklama"} optional={payment} required={!payment} maxLength={200} placeholder={payment ? "Örneğin havale, elden" : "Örneğin kurumlar beyannamesi ücreti"} value={note} onChange={(event) => setNote(event.target.value)} />
      {error ? <Alert tone="err">{error}</Alert> : null}
      <Button type="submit" busy={busy} className="w-full">{payment ? "Ödemeyi kaydet" : "Borcu kaydet"}</Button>
    </form>
  );
}

/** e-Defter tutan mükelleflerin yıllık ücreti tek pencerede yazılır. */
function LedgerFeesForm({ clients, today, onDone, onClose, onFail }: FormProps & { clients: OfficeClient[]; today: string; onDone: () => void }) {
  const list = clients.filter((client) => !client.endMonth && (client.ledgerFee || dutiesAt(client, today.slice(0, 7))?.defter));
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(list.map((client) => [client.id, toText(client.ledgerFee ?? 0)])));
  const { busy, error, setError, run } = useSubmit(onFail);

  function submit() {
    const fees: Record<string, number | null> = {};
    for (const client of list) {
      const text = texts[client.id].trim();
      const amount = text ? parseAmount(text) : null;
      if (text && !amount) {
        setError(`${client.name} tutarını rakamla yazın, örneğin 8.500`);
        return;
      }
      if (amount !== client.ledgerFee) {
        fees[client.id] = amount;
      }
    }
    if (Object.keys(fees).length) {
      void run(() => saveLedgerFees(fees), onDone);
    } else {
      onClose();
    }
  }

  return (
    <Modal wide title="Yıllık e-Defter ücretleri" description={`Tablodaki ${today.slice(0, 4)} e-Defter sütunuyla aynıdır, birini değiştirince diğeri de değişir. Bilmediğinizi boş bırakın.`} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        {list.length ? (
          <ul className="overflow-hidden rounded-lg border border-slate-300">
            {list.map((client) => (
              <li key={client.id} className="border-b border-slate-200 last:border-b-0">
                <label className="flex min-h-10 items-stretch">
                  <span className="flex min-w-0 flex-1 items-center px-3 text-sm font-medium">{client.name}</span>
                  <AmountInput label={`${client.name} yıllık e-Defter ücreti`} value={texts[client.id]} onChange={(value) => { setError(""); setTexts({ ...texts, [client.id]: value }); }} />
                </label>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-600">e-Defter tutan mükellef yok. Mükellefin kartında e-Defter beratını açın.</p>}
        <div className="mt-4 space-y-4">
          {error ? <Alert tone="err">{error}</Alert> : null}
          <Button type="submit" busy={busy} disabled={!list.length} className="h-12 w-full text-base">Kaydet</Button>
        </div>
      </form>
    </Modal>
  );
}

function AmountInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      placeholder="Tutar"
      value={value}
      onFocus={(event) => event.target.select()}
      onChange={(event) => onChange(event.target.value)}
      className="w-32 border-l border-slate-200 bg-white px-3 text-right text-base tabular-nums outline-none focus:ring-2 focus:ring-inset focus:ring-[#21579f] sm:text-sm"
    />
  );
}

function Confirm({ title, description, action, onDone, onClose, onFail }: FormProps & {
  title: string; description: string; action: () => Promise<unknown>; onDone: () => void;
}) {
  const { busy, error, run } = useSubmit(onFail);
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm leading-relaxed text-slate-600">{description}</p>
      {error ? <div className="mt-4"><Alert tone="err">{error}</Alert></div> : null}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="neutral" onClick={onClose}>Vazgeç</Button>
        <Button variant="danger" busy={busy} onClick={() => void run(action, onDone)}>Sil</Button>
      </div>
    </Modal>
  );
}
