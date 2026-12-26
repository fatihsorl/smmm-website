"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FiCalendar, FiCheck, FiChevronLeft, FiChevronRight, FiCreditCard, FiEdit2, FiMail, FiPlus, FiSearch, FiSettings, FiTrash2 } from "react-icons/fi";
import { formatAmount, formatDate, messageOf, parseAmount } from "@/lib/masraf-store";
import {
  Alert, AnimatedNumber, BalanceCard, Button, Card, EmptyState, IconButton, Modal, PageHeader, SelectField, Spinner,
  StatTile, SwitchField, TextAreaField, TextField,
} from "@/components/panel/ui";
import {
  deleteEntry, loadCari, matches, saveAccount, saveCariSettings, saveEntry, saveLedgerFees, savePast, sendReminder, startAccounts,
} from "@/components/yonetim/store";
import {
  isDue, isEmail, isLate, reminderMail, statementOf, type Account, type CariData, type CariSettings, type Entry, type Statement,
} from "@/lib/office/cari";
import { addMonths, dutiesAt, monthLabel, MONTHS } from "@/lib/office/rules";
import type { OfficeClient, OfficeData } from "@/lib/office/types";

type Row = { client: OfficeClient; account: Account; statement: Statement };
type Dialog =
  | { type: "start" }
  | { type: "settings" }
  | { type: "ledger" }
  | { type: "detail" | "remind" | "past"; id: string }
  | { type: "account"; client: OfficeClient }
  | { type: "entry"; id: string; kind: Entry["kind"] }
  | { type: "delete"; entry: Entry };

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

export default function OfficeCari({ data, onReload, onOpenClient, onNotice, onFail }: {
  data: OfficeData;
  onReload: () => Promise<void>;
  onOpenClient: (id: string) => void;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [cari, setCari] = useState<CariData | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    try {
      setCari(await loadCari());
      setError("");
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
  }, [onFail]);
  useEffect(() => void load(), [load]);

  const rows = useMemo<Row[]>(() => {
    const accounts = new Map(cari?.accounts.map((account) => [account.clientId, account]));
    return data.clients
      .flatMap((client) => {
        const account = accounts.get(client.id);
        return account ? [{ client, account, statement: statementOf(client, account, cari?.entries ?? [], data.today) }] : [];
      })
      .sort((a, b) => b.statement.lateMonths - a.statement.lateMonths || b.statement.balance - a.statement.balance || a.client.name.localeCompare(b.client.name, "tr"));
  }, [cari, data.clients, data.today]);

  if (!cari) {
    return error ? (
      <Card><EmptyState icon={FiCreditCard} title="Cari hesap açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : (
      <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>
    );
  }

  const waiting = data.clients.filter((client) => !client.endMonth && !rows.some((row) => row.client.id === client.id));
  const debt = rows.reduce((total, row) => total + Math.max(0, row.statement.balance), 0);
  const charged = rows.reduce((total, row) => total + row.statement.charged, 0);
  const collected = cari.entries
    .filter((entry) => entry.kind === "odeme" && entry.date.startsWith(data.today.slice(0, 7)))
    .reduce((total, entry) => total + entry.amount, 0);
  const late = rows.filter((row) => isLate(row.statement));
  const due = rows.filter((row) => isDue(row.client, row.account, row.statement, cari.reminders, data.today));
  const failed = rows.filter((row) => cari.reminders.find((item) => item.clientId === row.client.id)?.status === "hata");
  const visible = rows.filter((row) => matches(row.client, query));
  const close = () => setDialog(null);
  const rowOf = (id: string) => rows.find((row) => row.client.id === id);
  const done = (message: string, next: Dialog | null = null) => {
    setDialog(next);
    onNotice(message);
    void load();
  };
  const selected = dialog && "id" in dialog ? rowOf(dialog.id) : undefined;

  return (
    <>
      <PageHeader
        title="Cari Hesap"
        description="Aylık ücret her ayın başında borca yazılır, ödeme en eski borçtan düşer."
        actions={
          <>
            <Button variant="outline" icon={FiEdit2} onClick={() => setDialog({ type: "ledger" })}>e-Defter ücretleri</Button>
            <Button variant="outline" icon={FiSettings} onClick={() => setDialog({ type: "settings" })}>Hatırlatma ayarları</Button>
          </>
        }
      />
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      {failed.length ? (
        <div className="mb-4"><Alert tone="err">Hatırlatma gönderilemedi: {failed.map((row) => row.client.name).join(", ")}</Alert></div>
      ) : null}

      {rows.length ? (
        <>
          <div className="mb-5 grid gap-3 lg:grid-cols-[2fr_1fr]">
            <BalanceCard
              label="Toplam alacağınız"
              value={<AnimatedNumber value={debt} format={formatAmount} />}
              ratio={charged ? 1 - debt / charged : 0}
              caption={cari.settings.auto ? "Otomatik hatırlatma açık" : "Otomatik hatırlatma kapalı"}
            />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <StatTile label="2 ay ve üzeri geciken" value={`${late.length} mükellef`} />
              <StatTile label="Bu ay alınan ödeme" value={formatAmount(collected)} />
            </div>
          </div>
          <Card>
            <label className="group relative block p-3">
              <span className="sr-only">Mükellef ara</span>
              <FiSearch className="pointer-events-none absolute left-7 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mükellef adı veya vergi no ara" className="h-12 w-full rounded-xl bg-slate-50 pl-11 pr-4 text-base outline-none transition focus:bg-white focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm" />
            </label>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {visible.map((row) => (
                <li key={row.client.id} className="flex items-center gap-2 pr-3 transition hover:bg-[#21579f]/5 sm:pr-5">
                  <button
                    type="button"
                    onClick={() => setDialog({ type: "detail", id: row.client.id })}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#21579f]/25 sm:px-5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{row.client.name}</span>
                      <span className={`block text-sm ${isLate(row.statement) ? "text-red-700" : row.statement.lateAmount ? "text-amber-800" : "text-slate-500"}`}>{statusOf(row)}</span>
                    </span>
                    <span className={`shrink-0 text-right font-semibold tabular-nums ${isLate(row.statement) ? "text-red-700" : row.statement.balance <= 0 ? "text-emerald-700" : ""}`}>
                      {formatAmount(Math.abs(row.statement.balance))}
                    </span>
                  </button>
                  <span className="hidden lg:block"><Button variant="neutral" onClick={() => setDialog({ type: "past", id: row.client.id })}>Eski borç yaz</Button></span>
                  <span className="hidden sm:block"><Button variant="outline" onClick={() => setDialog({ type: "entry", id: row.client.id, kind: "odeme" })}>Ödeme al</Button></span>
                  <span className="sm:hidden"><IconButton icon={FiPlus} label={`${row.client.name}: ödeme al`} onClick={() => setDialog({ type: "entry", id: row.client.id, kind: "odeme" })} /></span>
                </li>
              ))}
            </ul>
            {visible.length ? null : <EmptyState icon={FiCreditCard} title="Mükellef bulunamadı" description="Farklı bir ad ya da vergi no yazın." />}
          </Card>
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
                <button type="button" onClick={() => setDialog({ type: "account", client })} className="min-h-10 rounded-lg bg-slate-100 px-3 text-sm transition hover:bg-[#21579f]/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25">
                  {client.name}{client.fee ? "" : ", ücret yazılmamış"}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {createPortal(
        <AnimatePresence>
          {dialog?.type === "start" ? (
            <StartForm key="start" clients={waiting} today={data.today} onClose={close} onFail={onFail} onDone={(count) => done(`${count} mükellefin takibi başladı`)} />
          ) : null}
          {dialog?.type === "settings" ? (
            <SettingsForm key="settings" settings={cari.settings} due={due} onClose={close} onFail={onFail} onDone={() => done("Hatırlatma ayarları kaydedildi")} />
          ) : null}
          {dialog?.type === "ledger" ? (
            <LedgerFeesForm key="ledger" clients={data.clients} today={data.today} onClose={close} onFail={onFail} onDone={() => { done("e-Defter ücretleri kaydedildi"); void onReload(); }} />
          ) : null}
          {dialog?.type === "account" ? (
            <AccountForm
              key="account"
              client={dialog.client}
              account={cari.accounts.find((item) => item.clientId === dialog.client.id) ?? null}
              today={data.today}
              onClose={close}
              onFail={onFail}
              onDone={() => { done(`${dialog.client.name}: hesap bilgileri kaydedildi`, { type: "detail", id: dialog.client.id }); void onReload(); }}
            />
          ) : null}
          {dialog?.type === "detail" && selected ? (
            <Detail
              key="detail"
              row={selected}
              cari={cari}
              onClose={close}
              onDialog={setDialog}
              onOpenClient={() => { close(); onOpenClient(selected.client.id); }}
            />
          ) : null}
          {dialog?.type === "entry" && selected ? (
            <EntryForm
              key="entry"
              row={selected}
              kind={dialog.kind}
              today={data.today}
              onClose={close}
              onFail={onFail}
              onDone={(amount) => done(`${selected.client.name}: ${formatAmount(amount)} ${dialog.kind === "odeme" ? "ödeme alındı" : "borç yazıldı"}`)}
            />
          ) : null}
          {dialog?.type === "past" && selected ? (
            <PastForm key="past" row={selected} today={data.today} onClose={close} onFail={onFail} onDone={() => done(`${selected.client.name}: eski borçlar kaydedildi`, { type: "detail", id: selected.client.id })} />
          ) : null}
          {dialog?.type === "remind" && selected ? (
            <RemindForm key="remind" row={selected} settings={cari.settings} onClose={close} onFail={(cause) => { onFail(cause); void load(); }} onDone={() => done(`${selected.client.name}: hatırlatma gönderildi`)} />
          ) : null}
          {dialog?.type === "delete" ? (
            <Confirm
              key="delete"
              title={dialog.entry.kind === "odeme" ? "Ödeme silinsin mi?" : "Ek borç silinsin mi?"}
              description={`${formatDate(dialog.entry.date)}, ${formatAmount(dialog.entry.amount)}. Bakiye yeniden hesaplanır.`}
              onClose={() => setDialog({ type: "detail", id: dialog.entry.clientId })}
              onFail={onFail}
              action={() => deleteEntry(dialog.entry.id)}
              onDone={() => done("Kayıt silindi", { type: "detail", id: dialog.entry.clientId })}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/** Pencerelerin ortak kaydetme akışı: bekletir, hatayı pencerede gösterir. */
function useSubmit(onFail: (cause: unknown) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>, onDone: () => void) {
    setBusy(true);
    setError("");
    try {
      await action();
      onDone();
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

type FormProps = { onClose: () => void; onFail: (cause: unknown) => void };

function Detail({ row, cari, onClose, onDialog, onOpenClient }: {
  row: Row; cari: CariData; onClose: () => void; onDialog: (dialog: Dialog) => void; onOpenClient: () => void;
}) {
  const { client, account, statement } = row;
  const last = cari.reminders.find((item) => item.clientId === client.id);
  return (
    <Modal wide title={client.name} description={statusOf(row)} onClose={onClose}>
      <p className="text-3xl font-semibold tabular-nums">{formatAmount(Math.abs(statement.balance))}</p>
      <p className="text-sm text-slate-600">
        {statement.balance < 0 ? "fazla ödeme" : "kalan borç"}
        {statement.lateAmount ? `, ${formatAmount(statement.lateAmount)} gecikti` : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={FiPlus} onClick={() => onDialog({ type: "entry", id: client.id, kind: "odeme" })}>Ödeme al</Button>
        <Button variant="outline" icon={FiCalendar} onClick={() => onDialog({ type: "past", id: client.id })}>Eski borç yaz</Button>
        <Button variant="neutral" onClick={() => onDialog({ type: "entry", id: client.id, kind: "borc" })}>Ek borç yaz</Button>
        <Button variant="neutral" icon={FiEdit2} onClick={() => onDialog({ type: "account", client })}>Ücret ve devir</Button>
        {statement.lateAmount ? <Button variant="neutral" icon={FiMail} onClick={() => onDialog({ type: "remind", id: client.id })}>Hatırlat</Button> : null}
      </div>
      <p className="mt-4 text-sm text-slate-600">
        {last ? `Son hatırlatma ${formatDate(last.day)}${last.status === "hata" ? ", gönderilemedi" : ""}. ` : ""}
        {account.remind ? "" : "Bu mükellefe otomatik hatırlatma kapalı. "}
        {isEmail(client.email) ? client.email : (
          <button type="button" onClick={onOpenClient} className="font-medium text-[#21579f] underline underline-offset-2">E-posta adresi yok, kartını açın</button>
        )}
      </p>
      {statement.lines.length ? (
        <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-200">
          {[...statement.lines].reverse().map((line) => (
            <li key={line.key} className="flex min-h-12 items-center gap-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium">{line.label}</span>
                <span className="block text-xs text-slate-500">{formatDate(line.date)}, bakiye {formatAmount(line.balance)}</span>
              </span>
              <span className={`shrink-0 font-semibold tabular-nums ${line.credit ? "text-emerald-700" : ""}`}>
                {line.credit ? `−${formatAmount(line.credit)}` : formatAmount(line.debit)}
              </span>
              {line.entry ? <IconButton icon={FiTrash2} tone="danger" label={`${line.label} kaydını sil`} onClick={() => onDialog({ type: "delete", entry: line.entry as Entry })} /> : <span className="w-10 shrink-0" />}
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-slate-600">İlk ücret {monthLabel(account.startMonth)} başında yazılacak.</p>}
    </Modal>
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
        <MonthSelect label="İlk borç yazılacak ay" hint="Önceki aylardan kalan borcu sonra mükellefin hesabına devir olarak yazabilirsiniz." value={month} today={today} onChange={setMonth} />
        {missing.length ? <Alert tone="info">Ücreti yazılmadığı için atlanacak: {missing.map((client) => client.name).join(", ")}</Alert> : null}
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} disabled={!ready.length} className="h-12 w-full text-base">Takibi başlat</Button>
      </form>
    </Modal>
  );
}

function AccountForm({ client, account, today, onDone, onClose, onFail }: FormProps & {
  client: OfficeClient; account: Account | null; today: string; onDone: () => void;
}) {
  const current = today.slice(0, 7);
  const lastFee = account?.fees.at(-1);
  const [startMonth, setStartMonth] = useState(account?.startMonth ?? current);
  const [opening, setOpening] = useState(toText(account?.opening ?? 0));
  const [fee, setFee] = useState(toText(lastFee?.amount ?? client.fee ?? 0));
  const [feeFrom, setFeeFrom] = useState(current);
  const [remind, setRemind] = useState(account?.remind ?? true);
  const { busy, error, setError, run } = useSubmit(onFail);
  const changed = Boolean(lastFee) && parseAmount(fee) !== lastFee?.amount;

  function submit() {
    const amount = parseAmount(fee);
    const debt = /^[0,.\s]*$/.test(opening) ? 0 : parseAmount(opening);
    if (!amount || debt === null) {
      setError(amount ? "Devreden borcu rakamla yazın, örneğin 8.500" : "Aylık ücreti rakamla yazın, örneğin 8.500");
      return;
    }
    // Ücret aynıysa başlangıç ayı da aynı kalır, geçmiş ücretler değişmez.
    const from = !lastFee ? startMonth : changed ? feeFrom : lastFee.from;
    void run(() => saveAccount({ clientId: client.id, startMonth, opening: debt, fee: amount, feeFrom: from, remind }), onDone);
  }

  return (
    <Modal title={client.name} description="Ücret, devir ve hatırlatma" onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Aylık ücret" placeholder="0,00" suffix="TL" inputMode="decimal" value={fee} onChange={(event) => setFee(event.target.value)} />
          {changed ? <MonthSelect label="Yeni ücretin ilk ayı" value={feeFrom} today={today} onChange={setFeeFrom} /> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <MonthSelect label="İlk borç yazılan ay" value={startMonth} today={today} onChange={setStartMonth} />
          <TextField label="Devreden borç" optional placeholder="0,00" suffix="TL" inputMode="decimal" value={opening} onChange={(event) => setOpening(event.target.value)} />
        </div>
        <SwitchField label="Otomatik hatırlatma gitsin" hint="Genel hatırlatma ayarı da açıksa geçerlidir." checked={remind} onChange={setRemind} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-12 w-full text-base">{account ? "Değişiklikleri kaydet" : "Takibi başlat"}</Button>
      </form>
    </Modal>
  );
}

function EntryForm({ row, kind, today, onDone, onClose, onFail }: FormProps & {
  row: Row; kind: Entry["kind"]; today: string; onDone: (amount: number) => void;
}) {
  const payment = kind === "odeme";
  // Kimlik pencere açılınca belirlenir; bağlantı kopup yeniden denenirse kayıt ikilenmez.
  const [id] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(payment ? toText(Math.max(0, row.statement.balance)) : "");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const { busy, error, setError, run } = useSubmit(onFail);
  return (
    <Modal title={payment ? "Ödeme al" : "Ek borç yaz"} description={`${row.client.name}, bakiye ${formatAmount(row.statement.balance)}`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const value = parseAmount(amount);
          if (!value) {
            setError("Tutarı rakamla yazın, örneğin 8.500");
            return;
          }
          void run(() => saveEntry({ id, clientId: row.client.id, kind, date, amount: value, note: note.trim() }), () => onDone(value));
        }}
      >
        <TextField label="Tutar" required placeholder="0,00" suffix="TL" inputMode="decimal" value={amount} onFocus={(event) => event.target.select()} onChange={(event) => setAmount(event.target.value)} />
        <TextField label="Tarih" type="date" required max={today} value={date} onChange={(event) => setDate(event.target.value)} />
        <TextField label={payment ? "Not" : "Açıklama"} optional={payment} required={!payment} maxLength={200} placeholder={payment ? "Örneğin havale, elden" : "Örneğin kurumlar beyannamesi ücreti"} value={note} onChange={(event) => setNote(event.target.value)} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-12 w-full text-base">{payment ? "Ödemeyi kaydet" : "Borcu kaydet"}</Button>
      </form>
    </Modal>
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
    <Modal wide title="Yıllık e-Defter ücretleri" description="Yılda bir alınan ücreti mükellefin yanına yazın, bilmediğinizi boş bırakın." onClose={onClose}>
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

/** İşaretlenince yanında tutar kutusu açılan satır; metin yoksa işaretsizdir. */
function CheckAmount({ label, name, value, onToggle, onChange }: {
  label: string; name: string; value: string | undefined; onToggle: () => void; onChange: (value: string) => void;
}) {
  const on = value !== undefined;
  return (
    <>
      <button type="button" role="checkbox" aria-checked={on} aria-label={`${name} ödenmedi`} onClick={onToggle} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-3 text-left text-sm hover:bg-[#21579f]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-[1.5px] ${on ? "border-amber-600 bg-amber-600 text-white" : "border-slate-400 bg-white"}`} aria-hidden>{on ? <FiCheck className="h-4 w-4" strokeWidth={3} /> : null}</span>
        <span className={on ? "font-medium" : ""}>{label}</span>
      </button>
      {on ? <AmountInput label={`${name} ödenmeyen tutar`} value={value} onChange={onChange} /> : null}
    </>
  );
}

/** Takip başlamadan önceki ödenmemiş aylar ve yıllık e-Defter ücretleri. İşaretlenen borç olur, işareti kalkan silinir. */
function PastForm({ row, today, onDone, onClose, onFail }: FormProps & { row: Row; today: string; onDone: () => void }) {
  const { client, account } = row;
  const current = today.slice(0, 7);
  const lastMonth = account.startMonth > current ? current : addMonths(account.startMonth, -1);
  const fee = account.fees[0]?.amount ?? client.fee ?? 0;
  const [year, setYear] = useState(Number(lastMonth.slice(0, 4)));
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(account.past).map(([month, amount]) => [month, toText(amount)])));
  const [ledgers, setLedgers] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(account.ledgers).map(([item, amount]) => [item, toText(amount)])));
  const { busy, error, setError, run } = useSubmit(onFail);

  const months = MONTHS.map((name, index) => ({ name, month: `${year}-${String(index + 1).padStart(2, "0")}` }));
  const open = months.filter(({ month }) => month <= lastMonth).map(({ month }) => month);
  const all = open.length > 0 && open.every((month) => month in texts);
  const chosen = Object.keys(texts).filter((month) => month <= lastMonth);
  const chosenYears = Object.keys(ledgers);
  const total = [...chosen.map((month) => texts[month]), ...Object.values(ledgers)].reduce((sum, text) => sum + (parseAmount(text) ?? 0), 0);
  const summary = [chosen.length ? `${chosen.length} ay` : "", chosenYears.length ? `${chosenYears.length} e-Defter` : ""].filter(Boolean).join(" ve ");

  function toggle(list: string[], on: boolean) {
    setTexts((value) => {
      const next = { ...value };
      for (const month of list) {
        if (!on) {
          delete next[month];
        } else if (!(month in next)) {
          next[month] = toText(fee);
        }
      }
      return next;
    });
  }

  function toggleLedger() {
    setError("");
    setLedgers(({ [year]: current, ...rest }) => (current === undefined ? { ...rest, [year]: toText(client.ledgerFee ?? 0) } : rest));
  }

  function submit() {
    const wrongYear = chosenYears.find((item) => !parseAmount(ledgers[item]));
    if (wrongYear) {
      setYear(Number(wrongYear));
      setError(`${wrongYear} e-Defter tutarını rakamla yazın, örneğin 8.500`);
      return;
    }
    const wrong = chosen.sort().find((month) => !parseAmount(texts[month]));
    if (wrong) {
      setYear(Number(wrong.slice(0, 4)));
      setError(`${monthLabel(wrong)} tutarını rakamla yazın, örneğin 8.500`);
      return;
    }
    const amounts = (keys: string[], from: Record<string, string>) => Object.fromEntries(keys.map((key) => [key, parseAmount(from[key]) as number]));
    void run(() => savePast(client.id, amounts(chosen, texts), amounts(chosenYears, ledgers)), onDone);
  }

  return (
    <Modal wide title="Eski borçlar" description={`${client.name}. Ödenmeyenleri işaretleyin, tutar farklıysa değiştirin.`} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center">
            <IconButton icon={FiChevronLeft} label="Önceki yıl" disabled={year <= 2015} onClick={() => setYear(year - 1)} />
            <span className="w-14 text-center font-semibold tabular-nums">{year}</span>
            <IconButton icon={FiChevronRight} label="Sonraki yıl" disabled={year >= Number(current.slice(0, 4))} onClick={() => setYear(year + 1)} />
          </div>
          {open.length ? (
            <button type="button" onClick={() => toggle(open, !all)} className="min-h-10 rounded-lg px-3 text-sm font-medium text-[#21579f] hover:bg-[#21579f]/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25">
              {all ? "Bu yılın işaretlerini kaldır" : "Bu yılın hepsini işaretle"}
            </button>
          ) : null}
        </div>
        <ul className="mt-3 grid overflow-hidden rounded-lg border border-slate-300 sm:grid-cols-2">
          {months.map(({ name, month }) => {
            if (month > lastMonth) {
              return (
                <li key={month} className="-mb-px flex min-h-11 items-center justify-between gap-3 border-b border-r border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">
                  <span>{name}</span><span className="text-xs">{month > current ? "Henüz gelmedi" : "Ücret zaten yazılı"}</span>
                </li>
              );
            }
            return (
              <li key={month} className={`-mb-px flex items-stretch border-b border-r border-slate-200 ${month in texts ? "bg-amber-50" : ""}`}>
                <CheckAmount
                  label={name}
                  name={monthLabel(month)}
                  value={texts[month]}
                  onToggle={() => { setError(""); toggle([month], !(month in texts)); }}
                  onChange={(value) => { setError(""); setTexts({ ...texts, [month]: value }); }}
                />
              </li>
            );
          })}
        </ul>
        <div className={`mt-3 flex items-stretch overflow-hidden rounded-lg border border-slate-300 ${String(year) in ledgers ? "bg-amber-50" : ""}`}>
          <CheckAmount
            label={`${year} e-Defter ücreti (yılda bir)`}
            name={`${year} e-Defter ücreti`}
            value={ledgers[year]}
            onToggle={toggleLedger}
            onChange={(value) => { setError(""); setLedgers({ ...ledgers, [year]: value }); }}
          />
        </div>
        <p className="mt-4 flex items-baseline justify-between gap-3 text-sm text-slate-600">
          <span>{summary ? `Bütün yıllarda ${summary} işaretli` : "Hiçbir şey işaretli değil"}</span>
          <span className="text-lg font-semibold tabular-nums text-[#0f2a4d]">{formatAmount(total)}</span>
        </p>
        <div className="mt-4 space-y-4">
          {account.opening ? <Alert tone="warn">Bu mükellefe ayrıca {formatAmount(account.opening)} devreden borç yazılı. Aynı borcu iki kez yazmayın.</Alert> : null}
          {error ? <Alert tone="err">{error}</Alert> : null}
          <Button type="submit" busy={busy} className="h-12 w-full text-base">Kaydet</Button>
        </div>
      </form>
    </Modal>
  );
}

function RemindForm({ row, settings, onDone, onClose, onFail }: FormProps & { row: Row; settings: CariSettings; onDone: () => void }) {
  const { busy, error, run } = useSubmit(onFail);
  const mail = reminderMail(row.client, row.statement, settings.paymentInfo);
  const ready = isEmail(row.client.email);
  return (
    <Modal wide title="Hatırlatma gönder" description={ready ? `Alıcı: ${row.client.email}` : "Mükellefin kartında geçerli bir e-posta yok."} onClose={onClose}>
      <div className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed">
        <p className="font-semibold">{mail.subject}</p>
        <p className="mt-3 whitespace-pre-line break-words">{mail.text}</p>
      </div>
      {error ? <div className="mt-4"><Alert tone="err">{error}</Alert></div> : null}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="neutral" onClick={onClose}>Vazgeç</Button>
        <Button icon={FiMail} busy={busy} disabled={!ready} onClick={() => void run(() => sendReminder(row.client.id), onDone)}>E-postayı gönder</Button>
      </div>
    </Modal>
  );
}

function SettingsForm({ settings, due, onDone, onClose, onFail }: FormProps & { settings: CariSettings; due: Row[]; onDone: () => void }) {
  const [auto, setAuto] = useState(settings.auto);
  const [paymentInfo, setPaymentInfo] = useState(settings.paymentInfo);
  const { busy, error, run } = useSubmit(onFail);
  return (
    <Modal title="Hatırlatma ayarları" description="İki aylık ücreti geciken mükellefe hafta içi sabah e-posta gider, en çok 30 günde bir." onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void run(() => saveCariSettings({ auto, paymentInfo: paymentInfo.trim() }), onDone); }}>
        <SwitchField label="Otomatik hatırlatma" checked={auto} onChange={setAuto} />
        {auto && !settings.auto ? (
          <Alert tone="warn">
            {due.length ? `Kaydedince ilk gönderimde e-posta gidecekler: ${due.map((row) => row.client.name).join(", ")}` : "Şu an hatırlatma gidecek mükellef yok."}
          </Alert>
        ) : null}
        <TextAreaField label="Ödeme bilgisi" optional maxLength={500} placeholder="Banka, hesap sahibi ve IBAN" hint="Yazarsanız hatırlatma e-postasına eklenir." value={paymentInfo} onChange={(event) => setPaymentInfo(event.target.value)} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-12 w-full text-base">Ayarları kaydet</Button>
      </form>
    </Modal>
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
