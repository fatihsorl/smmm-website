"use client";

import { useMemo, useState } from "react";
import { FiArchive, FiCheck, FiChevronRight, FiDownload, FiSearch } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import { Avatar } from "@/components/masraf/visuals";
import { Alert, Button, Card, EmptyState, PageHeader } from "@/components/panel/ui";
import { downloadMonth, matches, SessionExpired, shortDate } from "@/components/yonetim/store";
import { addMonths, KIND_LABELS, KINDS, monthLabel, obligationsOf, type Obligation } from "@/lib/office/rules";
import type { OfficeData } from "@/lib/office/types";

function Result({ item, today }: { item: Obligation; today: string }) {
  if (item.state === "onay") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-emerald-700">
        <FiCheck className="h-4 w-4 shrink-0" aria-hidden />
        <span className="sr-only">Onaylandı</span>
        {item.approvedAt ? shortDate(item.approvedAt) : "Onaylı"}
      </span>
    );
  }
  if (item.state === "yok") {
    return <span className="text-slate-500">Verilmedi</span>;
  }
  return item.deadline < today
    ? <span className="font-medium text-red-700">Eksik</span>
    : <span className="text-amber-800">Bekliyor</span>;
}

/** Biten ayların kaydı. Yalnızca okunur; düzeltme mükellefin kartından yapılır. */
export default function OfficeArchive({ data, onOpenClient, onExpired }: {
  data: OfficeData;
  onOpenClient: (id: string) => void;
  onExpired: () => void;
}) {
  const current = data.today.slice(0, 7);
  const months = useMemo(() => {
    const first = data.clients.map((client) => client.duties[0].from).sort()[0];
    const result = [];
    for (let month = current; first && month >= first; month = addMonths(month, -1)) {
      const rows = data.clients
        .map((client) => ({ client, items: obligationsOf(client, month, data.marks, data.official) }))
        .filter((row) => row.items.length > 0);
      const items = rows.flatMap((row) => row.items).filter((item) => item.state !== "yok");
      result.push({
        month,
        rows,
        total: items.length,
        done: items.filter((item) => item.state === "onay").length,
        missing: items.filter((item) => item.state === "bekliyor" && item.deadline < data.today).length,
      });
    }
    return result;
  }, [data, current]);

  const [selected, setSelected] = useState(months.find((item) => item.month < current)?.month ?? current);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = months.find((item) => item.month === selected) ?? months[0];

  async function download(month: string) {
    setBusy(true);
    setError("");
    try {
      await downloadMonth(month);
    } catch (cause) {
      if (cause instanceof SessionExpired) {
        onExpired();
      }
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  if (!active) {
    return (
      <>
        <PageHeader title="Geçmiş aylar" />
        <Card><EmptyState icon={FiArchive} title="Henüz kayıt yok" description="Mükellef ekleyince her ayın listesi burada birikir." /></Card>
      </>
    );
  }
  const rows = active.rows.filter((row) => matches(row.client, query));
  return (
    <>
      <PageHeader
        title="Geçmiş aylar"
        description="Ay bitince listesi silinmez, burada kalır."
        actions={<Button variant="outline" icon={FiDownload} busy={busy} onClick={() => void download(active.month)}>Bu ayı Excel’e indir</Button>}
      />
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      <div className="grid items-start gap-5 xl:grid-cols-[17rem_minmax(0,1fr)]">
        <ul className="flex gap-2 overflow-x-auto pb-1 xl:max-h-[75vh] xl:flex-col xl:overflow-y-auto">
          {months.map((item) => (
            <li key={item.month} className="shrink-0">
              <button
                type="button"
                aria-pressed={item.month === active.month}
                onClick={() => setSelected(item.month)}
                className={`w-52 rounded-2xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 xl:w-full ${
                  item.month === active.month ? "border-[#0f2a4d] bg-[#0f2a4d] text-white" : "border-slate-200 bg-white hover:border-[#21579f]"
                }`}
              >
                <span className="block font-semibold">{monthLabel(item.month)}</span>
                <span className="block text-sm opacity-75">{monthLabel(addMonths(item.month, -1))} dönemi</span>
                <span className="mt-1 block text-sm tabular-nums opacity-90">
                  {item.done}/{item.total} onaylı
                  {item.missing ? `, ${item.missing} eksik` : item.month === current ? ", sürüyor" : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <Card className="min-w-0">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <h2 className="text-lg font-semibold">{monthLabel(active.month)}</h2>
            <label className="group relative sm:w-72">
              <span className="sr-only">Mükellef ara</span>
              <FiSearch className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mükellef ara" className="h-11 w-full rounded-xl bg-slate-50 pl-11 pr-4 text-base outline-none transition focus:bg-white focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm" />
            </label>
          </div>

          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-separate border-spacing-0 border-t border-slate-200 text-left text-[13px]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="border-b border-r border-slate-200 px-3 py-1.5 font-medium">Mükellef</th>
                  {KINDS.map((kind) => <th key={kind} scope="col" className="border-b border-r border-slate-200 px-1.5 py-1.5 font-medium last:border-r-0">{KIND_LABELS[kind]}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ client, items }) => (
                  <tr key={client.id} className="hover:bg-[#21579f]/[0.04]">
                    <th scope="row" className="border-b border-r border-slate-200 p-0 font-medium">
                      <button type="button" onClick={() => onOpenClient(client.id)} className="min-h-8 w-full px-3 text-left hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">{client.name}</button>
                    </th>
                    {KINDS.map((kind) => {
                      const item = items.find((entry) => entry.kind === kind);
                      return <td key={kind} className="border-b border-r border-slate-200 px-1.5 last:border-r-0">{item ? <Result item={item} today={data.today} /> : <span className="text-slate-300">—</span>}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-slate-100 lg:hidden">
            {rows.map(({ client, items }) => (
              <li key={client.id} className="p-4">
                <button type="button" onClick={() => onOpenClient(client.id)} className="flex w-full items-center gap-3 text-left">
                  <Avatar name={client.name} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{client.name}</span>
                  <FiChevronRight className="h-5 w-5 text-slate-400" aria-hidden />
                </button>
                <dl className="mt-2 divide-y divide-slate-50 text-sm">
                  {items.map((item) => (
                    <div key={item.kind} className="flex min-h-9 items-center justify-between gap-3">
                      <dt className="text-slate-600">{KIND_LABELS[item.kind]}</dt>
                      <dd><Result item={item} today={data.today} /></dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          {rows.length ? null : <EmptyState icon={FiSearch} title="Mükellef bulunamadı" description="Aramayı ya da ayı değiştirin." />}
        </Card>
      </div>
    </>
  );
}
