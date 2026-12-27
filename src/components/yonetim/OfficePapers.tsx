"use client";

import { useCallback, useEffect, useState } from "react";
import { FiCheck, FiChevronLeft, FiChevronRight, FiInbox, FiSearch } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, Card, EmptyState, IconButton, PageHeader, Spinner } from "@/components/panel/ui";
import { inMonth, loadPapers, matches, savePaper } from "@/components/yonetim/store";
import { addMonths, dutiesAt, monthLabel } from "@/lib/office/rules";
import { paperKey, STEP_LABELS, STEPS, type Papers, type Step } from "@/lib/office/tasks";
import type { OfficeClient, OfficeData } from "@/lib/office/types";

export default function OfficePapers({ data, month, onMonth, onOpenClient, onFail }: {
  data: OfficeData;
  month: string;
  onMonth: (month: string) => void;
  onOpenClient: (id: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [papers, setPapers] = useState<Papers | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    try {
      setPapers(await loadPapers());
      setError("");
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
  }, [onFail]);
  useEffect(() => void load(), [load]);

  if (!papers) {
    return error ? (
      <Card><EmptyState icon={FiInbox} title="Evrak takibi açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>;
  }

  async function tick(client: OfficeClient, step: Step, done: boolean) {
    const key = paperKey(client.id, month, step);
    const put = (value: boolean) => setPapers((current) => {
      const next = { ...current };
      if (value) {
        next[key] = new Date().toISOString();
      } else {
        delete next[key];
      }
      return next;
    });
    setError("");
    put(done);
    try {
      await savePaper(client.id, month, step, done);
    } catch (cause) {
      // Kaydedilemeyen işaret ekranda kalmaz.
      put(!done);
      onFail(cause);
      setError(`${client.name}, ${STEP_LABELS[step]} kaydedilmedi. ${messageOf(cause)}`);
    }
  }

  const active = data.clients.filter((client) => dutiesAt(client, month));
  const has = (client: OfficeClient, step: Step) => Boolean(papers[paperKey(client.id, month, step)]);
  const rows = active.filter((client) => matches(client, query) && (!missing || !has(client, "geldi")));
  return (
    <>
      <PageHeader
        title={`${monthLabel(month)} evrak takibi`}
        description={`${inMonth(month)} verilecek beyannameler için gelen evrak. Yapılan adımın kutusuna dokunun.`}
        actions={
          <div className="flex items-center gap-1">
            <IconButton icon={FiChevronLeft} label="Önceki ay" onClick={() => onMonth(addMonths(month, -1))} />
            <span className="min-w-28 text-center text-sm font-medium">{monthLabel(month)}</span>
            <IconButton icon={FiChevronRight} label="Sonraki ay" onClick={() => onMonth(addMonths(month, 1))} />
          </div>
        }
      />
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <label className="group relative flex-1">
          <span className="sr-only">Mükellef ara</span>
          <FiSearch className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mükellef adı veya vergi no ara" className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-base outline-none transition focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm" />
        </label>
        <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-1" role="group" aria-label="Liste">
          {[false, true].map((value) => (
            <button key={String(value)} type="button" aria-pressed={missing === value} onClick={() => setMissing(value)} className={`min-h-10 rounded-lg px-4 text-sm font-medium transition-colors ${missing === value ? "bg-[#21579f] text-white" : "text-slate-600 hover:text-[#21579f]"}`}>
              {value ? "Evrakı gelmeyenler" : "Hepsi"}
            </button>
          ))}
        </div>
      </div>
      <section className="rounded-lg border border-slate-300 bg-white">
        <TableScroll className="overflow-x-auto lg:overflow-visible">
          <table className="w-full min-w-[560px] table-fixed border-separate border-spacing-0">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#0f2a4d] text-white">
                <th scope="col" className="w-10 rounded-tl-[7px] border-r border-white/15 text-xs font-normal text-white/60">No</th>
                <th scope="col" className="sticky left-0 z-[1] w-40 border-r border-white/15 bg-[#0f2a4d] px-3 text-left text-sm font-medium lg:static lg:w-[34%]">Mükellef</th>
                {STEPS.map((step) => (
                  <th key={step} scope="col" className="border-r border-white/15 px-2 py-2 text-center text-sm font-medium last:rounded-tr-[7px] last:border-r-0">
                    {STEP_LABELS[step]}
                    <span className="block text-xs font-normal tabular-nums opacity-80">{active.filter((client) => has(client, step)).length}/{active.length}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((client, index) => (
                <tr key={client.id} className="hover:bg-[#21579f]/[0.06]">
                  <td className="border-b border-r border-slate-200 bg-slate-50 text-center text-xs tabular-nums text-slate-500">{index + 1}</td>
                  <th scope="row" className="sticky left-0 z-[1] border-b border-r border-slate-200 bg-white p-0 text-left font-normal lg:static lg:bg-transparent">
                    <button type="button" title={client.fullName} onClick={() => onOpenClient(client.id)} className="flex h-8 w-full items-center px-3 text-left hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">
                      <span className="truncate text-sm font-medium">{client.name}</span>
                    </button>
                  </th>
                  {STEPS.map((step) => {
                    const done = has(client, step);
                    return (
                      <td key={step} className="border-b border-r border-slate-200 p-0 last:border-r-0">
                        <button
                          type="button"
                          aria-pressed={done}
                          aria-label={`${client.name}, ${STEP_LABELS[step]}`}
                          onClick={() => void tick(client, step, !done)}
                          className={`flex h-8 w-full items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] ${done ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : "text-slate-500 hover:bg-[#21579f]/10"}`}
                        >
                          {done ? <FiCheck className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden /> : <span className="h-4 w-4 rounded-[3px] border-[1.5px] border-current" aria-hidden />}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        {rows.length ? null : (
          <EmptyState
            icon={missing && !query && active.length ? FiCheck : FiSearch}
            title={missing && !query && active.length ? "Bütün evraklar geldi" : "Mükellef bulunamadı"}
            description={missing && !query && active.length ? `${monthLabel(month)} için beklenen evrak kalmadı.` : "Aramayı ya da ayı değiştirin."}
          />
        )}
      </section>
    </>
  );
}
