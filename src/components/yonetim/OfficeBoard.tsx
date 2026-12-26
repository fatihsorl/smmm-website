"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { FiAlertCircle, FiCheck, FiChevronLeft, FiChevronRight, FiClock, FiPlus, FiSearch, FiShield, FiUpload, FiUserPlus, FiUsers } from "react-icons/fi";
import { Avatar } from "@/components/masraf/visuals";
import { Alert, Button, Card, EmptyState, IconButton, PageHeader } from "@/components/panel/ui";
import { daysBetween, daysLeft, inMonth, joinDates, longDate, matches, planMonths, shortDate, TYPE_LABELS } from "@/components/yonetim/store";
import {
  addMonths, dutiesAt, expectedKeys, isOpen, KIND_LABELS, KINDS, monthLabel, MONTHS, nextOpening,
  obligationsOf, splitMonth, type Kind, type Obligation,
} from "@/lib/office/rules";
import { useCentered } from "@/components/yonetim/use-centered";
import type { OfficeClient, OfficeData } from "@/lib/office/types";

export type CellTarget = { client: OfficeClient; month: string; kind: Kind; obligation: Obligation | null };

/** Her ay açılmayan beyannameler; yıl şeridinde ayın altında yazar. */
function periodicOf(clients: OfficeClient[], month: string) {
  const labels: string[] = [];
  if (clients.some((client) => dutiesAt(client, month)?.muhtasar === "uc" && isOpen(client, "muhtasar", month))) {
    labels.push("3 aylık muhtasar");
  }
  for (const [kind, label] of [["gecici", "Geçici vergi"], ["gelir", "Gelir vergisi"], ["kurumlar", "Kurumlar"]] as const) {
    if (clients.some((client) => isOpen(client, kind, month))) {
      labels.push(label);
    }
  }
  // Yılın son e-Defter dönemi şahısta Nisan'da, şirkette Mayıs'ta; kimin için olduğu yazılır.
  const ledger = clients.filter((client) => isOpen(client, "defter", month));
  if (ledger.length) {
    const people = ledger.filter((client) => client.type === "ŞAHIS").length;
    labels.push(people === ledger.length ? "e-Defter (şahıs)" : people ? "e-Defter" : "e-Defter (şirket)");
  }
  return labels;
}

function YearStrip({ data, month, onSelect }: { data: OfficeData; month: string; onSelect: (month: string) => void }) {
  const months = planMonths(month, data.today);
  const strip = useCentered<HTMLDivElement>(month);
  const current = data.today.slice(0, 7);
  return (
    <Card className="mb-5 overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-3 sm:px-5">
        <h2 className="text-sm font-medium text-slate-600">Hangi ay ne açılıyor?</h2>
        <div className="flex items-center gap-1">
          <IconButton icon={FiChevronLeft} label="Önceki 12 ay" onClick={() => onSelect(addMonths(month, -12))} />
          <span className="text-center text-sm font-semibold tabular-nums">{monthLabel(months[0])} – {monthLabel(months[11])}</span>
          <IconButton icon={FiChevronRight} label="Sonraki 12 ay" onClick={() => onSelect(addMonths(month, 12))} />
        </div>
      </div>
      <div ref={strip} className="flex snap-x gap-1.5 overflow-x-auto p-3 [scrollbar-width:thin] xl:grid xl:grid-cols-12">
        {months.map((value) => {
          const [year, number] = splitMonth(value);
          const all = data.clients.flatMap((client) => obligationsOf(client, value, data.marks, data.official));
          const open = all.filter((item) => item.state !== "yok");
          const done = open.filter((item) => item.state === "onay").length;
          const selected = value === month;
          return (
            <button
              key={value}
              type="button"
              data-selected={selected}
              aria-current={selected ? "date" : undefined}
              onClick={() => onSelect(value)}
              className={`relative flex min-h-32 w-28 shrink-0 snap-center flex-col rounded-xl px-2.5 py-2.5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 xl:w-auto ${
                selected ? "text-white" : "bg-slate-50 text-slate-800 hover:bg-[#21579f]/10"
              }`}
            >
              {selected ? (
                <motion.span
                  layoutId="office-month"
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  className="absolute inset-0 rounded-xl bg-[#0f2a4d]"
                />
              ) : null}
              <span className="relative flex items-center justify-between text-sm font-semibold">
                <span>
                  {MONTHS[number - 1]}
                  {number === 1 ? <span className="font-medium opacity-70"> {year}</span> : null}
                  <span className="block text-xs font-normal opacity-70">{MONTHS[(number + 10) % 12]} dönemi</span>
                </span>
                {value === current ? <span className={`h-2 w-2 rounded-full ${selected ? "bg-amber-300" : "bg-amber-500"}`} title="Bu ay" /> : null}
              </span>
              <span className={`relative mt-1.5 flex-1 space-y-0.5 text-xs leading-4 ${selected ? "text-sky-100" : "text-[#21579f]"}`}>
                {periodicOf(data.clients, value).map((label) => (
                  <span key={label} className="block">{label}</span>
                ))}
              </span>
              {open.length ? (
                <span className={`relative mt-2 block text-xs tabular-nums ${selected ? "text-white/80" : "text-slate-500"}`}>
                  {done}/{open.length}
                  <span className={`mt-1 block h-1 overflow-hidden rounded-full ${selected ? "bg-white/20" : "bg-slate-200"}`}>
                    <span
                      className="block h-full rounded-full bg-emerald-500 transition-[width] duration-500"
                      style={{ width: `${(done / open.length) * 100}%` }}
                    />
                  </span>
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

const urgency = (item: Obligation, today: string) => {
  const days = daysBetween(today, item.deadline);
  return days < 0 ? "late" : days <= 5 ? "soon" : "calm";
};

const PENDING = {
  late: "border-red-400 bg-red-50 text-red-700 hover:bg-red-100",
  soon: "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100",
  calm: "border-slate-300 bg-white text-slate-500 hover:border-[#21579f] hover:bg-[#21579f]/5",
};

/** Excel hücresi gibi: tıklanan yer hücrenin tamamı. */
function GridCell({ target, today, onPick }: { target: CellTarget; today: string; onPick: (target: CellTarget) => void }) {
  const { client, kind, obligation, month } = target;
  const name = `${client.name}, ${KIND_LABELS[kind]}`;
  const base = "flex h-8 w-full items-center justify-center text-sm transition-colors focus-visible:relative focus-visible:z-[1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]";
  if (!obligation) {
    return (
      <button
        type="button"
        onClick={() => onPick(target)}
        aria-label={`${name}: ${monthLabel(month)} listesinde yok. Bu ay için aç`}
        title="Bu ay verilmiyor. Gerekirse açın"
        className={`${base} group text-slate-300 hover:bg-slate-100 hover:text-[#21579f]`}
      >
        <span className="group-hover:hidden">—</span>
        <FiPlus className="hidden h-4 w-4 group-hover:block" aria-hidden />
      </button>
    );
  }
  if (obligation.state === "yok") {
    return (
      <button type="button" onClick={() => onPick(target)} aria-label={`${name}: bu ay verilmeyecek`} title="Bu ay verilmeyecek" className={`${base} bg-slate-100 text-slate-500 line-through`}>
        yok
      </button>
    );
  }
  const done = obligation.state === "onay";
  const tone = { late: "bg-red-100 text-red-700 hover:bg-red-200", soon: "bg-amber-100 text-amber-900 hover:bg-amber-200", calm: "bg-white text-slate-500 hover:bg-[#21579f]/10" };
  return (
    <button
      type="button"
      onClick={() => onPick(target)}
      aria-label={`${name}: ${done ? "onaylandı" : `bekliyor, son gün ${shortDate(obligation.deadline)}. Onaylandı yap`}`}
      className={`${base} ${done ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : tone[urgency(obligation, today)]}`}
    >
      {done ? <FiCheck className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden /> : <span className="h-4 w-4 rounded-[3px] border-[1.5px] border-current" aria-hidden />}
    </button>
  );
}

/** Telefonda beyannamenin adını taşıyan düğme. */
function Chip({ client, obligation, month, today, onPick }: {
  client: OfficeClient;
  obligation: Obligation;
  month: string;
  today: string;
  onPick: (target: CellTarget) => void;
}) {
  const { kind, state } = obligation;
  const tone = state === "yok"
    ? "bg-slate-100 text-slate-500 line-through"
    : state === "onay" ? "bg-emerald-100 text-emerald-900" : `border-2 ${PENDING[urgency(obligation, today)]}`;
  const status = state === "yok" ? "bu ay verilmeyecek" : state === "onay" ? "onaylandı" : `bekliyor, son gün ${shortDate(obligation.deadline)}. Onaylandı yap`;
  return (
    <button
      type="button"
      onClick={() => onPick({ client, month, kind, obligation })}
      aria-label={`${client.name}, ${KIND_LABELS[kind]}: ${status}`}
      className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 ${tone}`}
    >
      {state === "onay" ? <FiCheck className="h-4 w-4" strokeWidth={3} aria-hidden /> : null}
      {KIND_LABELS[kind]}
    </button>
  );
}

function KindHead({ kind, data, month, active, onToggle }: {
  kind: Kind;
  data: OfficeData;
  month: string;
  active: boolean;
  onToggle: () => void;
}) {
  const items = data.clients
    .flatMap((client) => obligationsOf(client, month, data.marks, data.official))
    .filter((item) => item.kind === kind && item.state !== "yok");
  const done = items.filter((item) => item.state === "onay").length;
  const next = items.length ? null : nextOpening(data.clients, kind, month);
  const dates = [...new Set(items.map((item) => item.deadline))].sort();
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={!items.length}
      onClick={onToggle}
      className={`flex h-full w-full min-w-28 flex-col rounded-md px-1.5 py-1.5 text-left font-normal transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40 lg:min-w-0 lg:items-center lg:text-center ${
        active ? "bg-white text-[#0f2a4d]" : items.length ? "text-white hover:bg-white/10" : "text-white/60"
      }`}
    >
      <span className="text-sm font-medium leading-tight">{KIND_LABELS[kind]}</span>
      {items.length ? (
        <>
          <span className="text-xs tabular-nums opacity-80">{done}/{items.length}</span>
          <span className="text-xs opacity-80">{joinDates(dates)}</span>
        </>
      ) : (
        <span className="mt-0.5 text-xs">{next ? `${inMonth(next)} açılır` : "Tabi olan yok"}</span>
      )}
    </button>
  );
}

export default function OfficeBoard({ data, month, onMonth, onPick, onOpenClient, onImport, onAdd }: {
  data: OfficeData;
  month: string;
  onMonth: (month: string) => void;
  onPick: (target: CellTarget) => void;
  onOpenClient: (id: string) => void;
  onImport: () => void;
  onAdd: () => void;
}) {
  const [query, setQuery] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [kindFilter, setKindFilter] = useState<Kind | null>(null);
  const { today } = data;

  const { late, upcoming } = useMemo(() => {
    const waiting = data.clients.flatMap((client) => {
      const items: Array<{ client: OfficeClient; month: string; item: Obligation }> = [];
      const current = today.slice(0, 7);
      for (let value = client.duties[0].from; value <= current; value = addMonths(value, 1)) {
        for (const item of obligationsOf(client, value, data.marks, data.official)) {
          if (item.state === "bekliyor") {
            items.push({ client, month: value, item });
          }
        }
      }
      return items;
    });
    const future = waiting.filter(({ item }) => item.deadline >= today);
    const nearest = future.map(({ item }) => item.deadline).sort()[0];
    return {
      late: waiting.filter(({ item }) => item.deadline < today).sort((a, b) => a.item.deadline.localeCompare(b.item.deadline)),
      upcoming: nearest ? { date: nearest, items: future.filter(({ item }) => item.deadline === nearest) } : null,
    };
  }, [data, today]);

  if (!data.clients.length) {
    return (
      <>
        <PageHeader title="Beyannameler" />
        <Card>
          <EmptyState
            icon={FiUsers}
            title="Mükelleflerinizi ekleyin"
            description="Aylık takip Excel’inizi yükleyin; mükellefler, dönemler ve işaretler birlikte gelir."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button icon={FiUpload} onClick={onImport}>Excel’den aktar</Button>
                <Button variant="outline" icon={FiUserPlus} onClick={onAdd}>Elle ekle</Button>
              </div>
            }
          />
        </Card>
      </>
    );
  }

  const rows = data.clients
    .map((client) => ({ client, items: obligationsOf(client, month, data.marks, data.official) }))
    .filter(({ client, items }) => {
      const relevant = kindFilter ? items.filter((item) => item.kind === kindFilter) : items;
      return (
        matches(client, query) &&
        // Bu ay beyannamesi olmayan mükellef listeyi doldurmaz; adıyla aranınca çıkar.
        (items.length > 0 || Boolean(query.trim() && dutiesAt(client, month))) &&
        (!kindFilter || relevant.length > 0) &&
        (!onlyOpen || relevant.some((item) => item.state === "bekliyor"))
      );
    });
  const idle = data.clients.filter(
    (client) => dutiesAt(client, month) && !obligationsOf(client, month, data.marks, data.official).length,
  ).length;
  const expected = [...expectedKeys(month)];
  const checked = data.calendarOk && expected.every(([key]) => data.official[key]);
  const heads = (kind: Kind) => (
    <KindHead
      kind={kind}
      data={data}
      month={month}
      active={kindFilter === kind}
      onToggle={() => setKindFilter((value) => (value === kind ? null : kind))}
    />
  );

  return (
    <>
      <PageHeader
        title={`${monthLabel(month)} beyannameleri`}
        description={`${monthLabel(addMonths(month, -1))} dönemi işaretleniyor. Onaylanan beyannamenin kutusuna dokunun.`}
        actions={<Button variant="outline" icon={FiUserPlus} onClick={onAdd}>Mükellef ekle</Button>}
      />

      {data.unknown.length ? (
        <div className="mb-5">
          <Alert tone="err">
            GİB takviminde bu listenin tanımadığı bir beyanname dönemi var: {data.unknown.join(", ")}. GİB’in vergi takvimine bakın.
          </Alert>
        </div>
      ) : null}

      <YearStrip data={data} month={month} onSelect={(value) => { setKindFilter(null); onMonth(value); }} />

      <div className="mb-5 grid gap-3 lg:grid-cols-2">
        {late.length ? (
          <section className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <h2 className="flex items-center gap-2 font-semibold text-red-800">
              <FiAlertCircle className="h-5 w-5 shrink-0" aria-hidden />
              Süresi geçen {late.length} beyanname
            </h2>
            <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto">
              {late.map(({ client, month: value, item }) => (
                <li key={`${client.id}${value}${item.kind}`}>
                  <button type="button" onClick={() => onOpenClient(client.id)} className="flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-2 text-left text-sm text-red-900 hover:bg-red-100">
                    <span className="min-w-0"><strong className="font-semibold">{client.name}</strong> {KIND_LABELS[item.kind]}</span>
                    <span className="shrink-0 text-red-700">son gün {shortDate(item.deadline)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {upcoming ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
            <h2 className="flex items-center gap-2 font-semibold">
              <FiClock className="h-5 w-5 shrink-0" aria-hidden />
              {longDate(upcoming.date)}, {daysLeft(today, upcoming.date)}
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {KINDS.map((kind) => {
                const names = upcoming.items.filter(({ item }) => item.kind === kind).map(({ client }) => client.name);
                return names.length ? (
                  <li key={kind}>
                    <strong className="font-semibold">{KIND_LABELS[kind]}:</strong>{" "}
                    {names.slice(0, 6).join(", ")}{names.length > 6 ? ` ve ${names.length - 6} mükellef daha` : ""}
                  </li>
                ) : null;
              })}
            </ul>
          </section>
        ) : null}
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <label className="group relative flex-1">
          <span className="sr-only">Mükellef ara</span>
          <FiSearch className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Mükellef adı veya vergi no ara"
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-base outline-none transition focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm"
          />
        </label>
        <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-1" role="group" aria-label="Liste">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={onlyOpen === value}
              onClick={() => setOnlyOpen(value)}
              className={`relative min-h-10 rounded-lg px-4 text-sm font-medium transition-colors ${onlyOpen === value ? "text-white" : "text-slate-600 hover:text-[#21579f]"}`}
            >
              {onlyOpen === value ? <motion.span layoutId="office-filter" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-lg bg-[#21579f]" /> : null}
              <span className="relative">{value ? "Bekleyenler" : "Hepsi"}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3 flex gap-1.5 overflow-x-auto rounded-2xl bg-[#0f2a4d] p-2 lg:hidden">
        {KINDS.map((kind) => <div key={kind} className="shrink-0">{heads(kind)}</div>)}
      </div>

      <section className="rounded-lg border border-slate-300 bg-white">
        <table className="hidden w-full table-fixed border-separate border-spacing-0 lg:table">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#0f2a4d] text-white">
              <th scope="col" className="w-10 rounded-tl-[7px] border-r border-white/15 text-xs font-normal text-white/60">No</th>
              <th scope="col" className="w-[25%] border-r border-white/15 px-3 text-left text-sm font-medium">Mükellef</th>
              {KINDS.map((kind, index) => (
                <th key={kind} scope="col" className={`p-0.5 align-top ${index === KINDS.length - 1 ? "rounded-tr-[7px]" : "border-r border-white/15"}`}>{heads(kind)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ client, items }, index) => (
              <tr key={client.id} className="group/row hover:bg-[#21579f]/[0.06]">
                <td className="border-b border-r border-slate-200 bg-slate-50 text-center text-xs tabular-nums text-slate-500">{index + 1}</td>
                <th scope="row" className="border-b border-r border-slate-200 p-0 text-left font-normal">
                  <button type="button" title={client.fullName || TYPE_LABELS[client.type]} onClick={() => onOpenClient(client.id)} className="flex h-8 w-full items-center justify-between gap-2 px-3 text-left hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">
                    <span className="truncate text-sm font-medium">{client.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">{client.type === "ŞAHIS" ? "Şahıs" : client.type === "LTD" ? "Ltd" : "AŞ"}</span>
                  </button>
                </th>
                {KINDS.map((kind) => (
                  <td key={kind} className={`border-b border-r border-slate-200 p-0 last:border-r-0 ${kindFilter && kindFilter !== kind ? "opacity-30" : ""}`}>
                    <GridCell today={today} onPick={onPick} target={{ client, month, kind, obligation: items.find((item) => item.kind === kind) ?? null }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <ul className="divide-y divide-slate-100 lg:hidden">
          <AnimatePresence initial={false}>
            {rows.map(({ client, items }) => (
              <motion.li key={client.id} exit={{ opacity: 0, height: 0 }} className="p-4">
                <button type="button" onClick={() => onOpenClient(client.id)} className="flex w-full items-center gap-3 text-left">
                  <Avatar name={client.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{client.name}</span>
                    <span className="block text-xs text-slate-500">{TYPE_LABELS[client.type]}</span>
                  </span>
                  <FiChevronRight className="h-5 w-5 text-slate-400" aria-hidden />
                </button>
                <div className="mt-3 flex flex-wrap gap-2">
                  {items.filter((item) => !kindFilter || item.kind === kindFilter).map((item) => (
                    <Chip key={item.kind} client={client} obligation={item} month={month} today={today} onPick={onPick} />
                  ))}
                  {items.length ? null : <p className="text-sm text-slate-500">Bu ay beyannamesi yok.</p>}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {rows.length ? null : (
          <EmptyState
            icon={onlyOpen && !query ? FiCheck : FiSearch}
            title={onlyOpen && !query ? "Bekleyen beyanname kalmadı" : "Mükellef bulunamadı"}
            description={onlyOpen && !query ? `${monthLabel(month)} listesinde hepsi onaylandı.` : "Aramayı ya da ayı değiştirin."}
          />
        )}
      </section>

      {idle ? <p className="mt-4 text-sm text-slate-600">{idle} mükellefin bu ay beyannamesi yok, listede gösterilmiyor. Adıyla arayınca çıkar.</p> : null}
      <p className="mt-4 flex gap-2 text-sm text-slate-600">
        <FiShield className={`mt-0.5 h-4 w-4 shrink-0 ${checked ? "text-emerald-600" : "text-amber-600"}`} aria-hidden />
        {checked
          ? `GİB vergi takvimiyle karşılaştırıldı: ${monthLabel(month)} içinde verilecek beyanname türlerinin hepsi listede.`
          : data.calendarOk
            ? "GİB bu ayın takvimini henüz tam yayımlamadı. Açılan beyannameler kesin, son günler yasadaki tarihe göre yazıldı."
            : "GİB takvimine şu an ulaşılamıyor. Son günler yasadaki tarihe göre yazıldı, süre uzatması varsa görünmez."}
      </p>
    </>
  );
}
