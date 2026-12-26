"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FiChevronRight, FiFileText, FiSearch, FiTrash2 } from "react-icons/fi";
import { entryDetail, entryTitle } from "@/components/masraf/statement";
import { Avatar, EntryIcon } from "@/components/masraf/visuals";
import { IconButton } from "@/components/panel/ui";
import {
  formatAmount,
  formatDate,
  receiptUrl,
  type Client,
  type Entry,
} from "@/lib/masraf-store";

const TH = "whitespace-nowrap px-4 py-3 font-medium";

/** Satırlar sırayla belirir; uzun listede bekletmemek için gecikme sınırlı. */
const rowMotion = (index: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.3, delay: Math.min(index, 8) * 0.04 },
});

export type ClientRow = { client: Client; spent: number; paid: number; due: number };

export function SearchBox({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative border-b border-slate-100 p-3">
      <FiSearch className="pointer-events-none absolute left-7 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-xl bg-slate-50 pl-11 pr-4 text-base outline-none transition placeholder:text-slate-500 focus:bg-white focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm"
      />
    </div>
  );
}

function DueBadge({ due }: { due: number }) {
  const [label, tone] =
    due > 0
      ? ["Alacak", "bg-amber-50 text-amber-800"]
      : due < 0
        ? ["Kalan avans", "bg-emerald-50 text-emerald-800"]
        : ["Kapalı", "bg-slate-100 text-slate-600"];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{label}</span>;
}

export function ClientList({ rows, onSelect }: { rows: ClientRow[]; onSelect: (id: string) => void }) {
  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        {rows.map(({ client, due }, index) => (
          <motion.li key={client.id} {...rowMotion(index)}>
            <button
              type="button"
              onClick={() => onSelect(client.id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 active:bg-slate-100"
            >
              <Avatar name={client.name} />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium">{client.name}</span>
                <span className="block text-sm text-slate-500">{client.caseNo || "Dosya no yok"}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-semibold tabular-nums">{formatAmount(Math.abs(due))}</span>
                <span className="mt-1 block"><DueBadge due={due} /></span>
              </span>
              <FiChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
            </button>
          </motion.li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#0f2a4d] text-white">
            <tr>
              <th className={TH}>Müvekkil</th>
              <th className={TH}>Dosya no</th>
              <th className={`${TH} text-right`}>Masraf</th>
              <th className={`${TH} text-right`}>Alınan</th>
              <th className={`${TH} text-right`}>Bakiye</th>
              <th className={TH}>Durum</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ client, spent, paid, due }, index) => (
              <motion.tr
                key={client.id}
                {...rowMotion(index)}
                onClick={() => onSelect(client.id)}
                className="group cursor-pointer border-t border-slate-100 transition-colors even:bg-slate-50/60 hover:bg-sky-50"
              >
                <td className="px-4 py-3">
                  <button type="button" className="flex items-center gap-3 text-left font-medium transition-colors group-hover:text-[#21579f]">
                    <Avatar name={client.name} />
                    {client.name}
                  </button>
                </td>
                <td className="px-4 py-3 text-slate-600">{client.caseNo || "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatAmount(spent)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatAmount(paid)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                  {formatAmount(Math.abs(due))}
                </td>
                <td className="px-4 py-3"><DueBadge due={due} /></td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function EntryActions({ entry, onDelete }: { entry: Entry; onDelete: (entry: Entry) => void }) {
  return (
    <div className="flex items-center justify-end">
      {entry.receiptName ? (
        <a
          href={receiptUrl(entry)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium text-[#21579f] transition hover:bg-[#21579f]/5"
        >
          <FiFileText className="h-4 w-4" aria-hidden />
          Fişi aç
        </a>
      ) : entry.type === "masraf" ? (
        <span className="whitespace-nowrap px-3 text-sm text-amber-800">Fiş yok</span>
      ) : null}
      <IconButton icon={FiTrash2} label="Kaydı sil" tone="danger" onClick={() => onDelete(entry)} />
    </div>
  );
}

function EntryAmount({ entry }: { entry: Entry }) {
  return (
    <span className={`whitespace-nowrap font-semibold tabular-nums ${entry.type === "odeme" ? "text-emerald-700" : ""}`}>
      {entry.type === "odeme" ? "-" : ""}{formatAmount(entry.amount)}
    </span>
  );
}

/** clientName verilirse her satırda müvekkil adı da yazar. */
export function EntryList({
  entries,
  clientName,
  onDelete,
}: {
  entries: Entry[];
  clientName?: (entry: Entry) => string;
  onDelete: (entry: Entry) => void;
}) {
  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        <AnimatePresence initial>
        {entries.map((entry, index) => (
          <motion.li
            key={entry.id}
            {...rowMotion(index)}
            exit={{ opacity: 0, x: -60, height: 0, transition: { duration: 0.28 } }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-1.5 pt-3.5">
            <div className="flex items-start gap-3">
              <EntryIcon entry={entry} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{entryTitle(entry)}</p>
                {clientName ? <p className="break-words text-sm text-slate-700">{clientName(entry)}</p> : null}
                <p className="break-words text-sm text-slate-500">
                  {[formatDate(entry.date), entryDetail(entry)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <EntryAmount entry={entry} />
            </div>
            <EntryActions entry={entry} onDelete={onDelete} />
            </div>
          </motion.li>
        ))}
        </AnimatePresence>
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#0f2a4d] text-white">
            <tr>
              <th className={TH}>Tarih</th>
              {clientName ? <th className={TH}>Müvekkil</th> : null}
              <th className={TH}>İşlem</th>
              <th className={TH}>Açıklama</th>
              <th className={`${TH} text-right`}>Tutar</th>
              <th className={TH}><span className="sr-only">İşlemler</span></th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial>
            {entries.map((entry, index) => (
              <motion.tr
                key={entry.id}
                {...rowMotion(index)}
                exit={{ opacity: 0, x: -40, transition: { duration: 0.22 } }}
                className="border-t border-slate-100 even:bg-slate-50/60">
                <td className="whitespace-nowrap px-4 py-2">{formatDate(entry.date)}</td>
                {clientName ? <td className="px-4 py-2 font-medium">{clientName(entry)}</td> : null}
                <td className="px-4 py-2">
                  <span className="flex items-center gap-3 font-medium">
                    <EntryIcon entry={entry} />
                    {entryTitle(entry)}
                  </span>
                </td>
                <td className="px-4 py-2 text-slate-600">{entryDetail(entry) || "—"}</td>
                <td className="px-4 py-2 text-right"><EntryAmount entry={entry} /></td>
                <td className="px-2 py-2"><EntryActions entry={entry} onDelete={onDelete} /></td>
              </motion.tr>
            ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
    </>
  );
}
