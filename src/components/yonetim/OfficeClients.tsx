"use client";

import { useCallback, useEffect, useState } from "react";
import { FiChevronRight, FiExternalLink, FiLock, FiSearch, FiUpload, FiUserPlus, FiUsers } from "react-icons/fi";
import { formatAmount, messageOf } from "@/lib/masraf-store";
import { Alert, Button, EmptyState, PageHeader } from "@/components/panel/ui";
import { ACCESS } from "@/components/yonetim/ClientCard";
import { loadAllSecrets, matches, TYPE_LABELS } from "@/components/yonetim/store";
import { monthLabel } from "@/lib/office/rules";
import type { OfficeClient, Secrets } from "@/lib/office/types";

const CELL = "border-b border-r border-slate-200 p-0";
const HEAD = "border-r border-white/15 px-2 py-1.5 text-left font-medium";
/** Kolon genişlikleri; kalan yer mükellef adına gider. */
const WIDTHS: Record<keyof Secrets, string> = {
  gibUser: "w-[9.5%]", gibPassword: "w-[10%]", sgkUser: "w-[11.5%]", sgkCode: "w-[4.5%]", sgkSystem: "w-[11%]", sgkWorkplace: "w-[11%]",
};

export default function OfficeClients({ clients, onOpen, onAdd, onImport, onPassword, onNotice, onFail }: {
  clients: OfficeClient[];
  onOpen: (id: string) => void;
  onAdd: () => void;
  onImport: () => void;
  onPassword: () => void;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [query, setQuery] = useState("");
  const [ended, setEnded] = useState(false);
  const [secrets, setSecrets] = useState<Record<string, Secrets> | null>(null);
  const [error, setError] = useState("");
  /** Son kopyalanan kutu yeşil kalır, hangisinde kalındığı görünsün. */
  const [copied, setCopied] = useState("");

  const load = useCallback(() => loadAllSecrets().then(
    (value) => { setSecrets(value); setError(""); },
    (cause) => { onFail(cause); setError(`Giriş bilgileri okunamadı. ${messageOf(cause)}`); },
  ), [onFail]);
  useEffect(() => { void load(); }, [load, clients]);

  const endedCount = clients.filter((client) => client.endMonth).length;
  const list = clients.filter((client) => matches(client, query) && (ended || !client.endMonth));

  function copyButton(client: OfficeClient, key: string, label: string, value: string | undefined, className: string) {
    if (!value) {
      return null;
    }
    const id = `${client.id}|${key}`;
    return (
      <button
        type="button"
        title={`${label} kopyala`}
        aria-label={`${client.name}, ${label}: ${value}. Kopyala`}
        onClick={() => void navigator.clipboard.writeText(value).then(
          () => { setCopied(id); onNotice(`${client.name}: ${label} kopyalandı`); },
          () => onNotice("Kopyalanamadı, elle seçip kopyalayın"),
        )}
        className={`text-left tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] ${copied === id ? "bg-emerald-100 text-emerald-900" : "hover:bg-[#21579f]/10"} ${className}`}
      >
        {value}
      </button>
    );
  }
  const inTable = "block min-h-8 w-full break-all px-2 py-1";
  const subtitle = (client: OfficeClient) =>
    client.endMonth ? `Takibi ${monthLabel(client.endMonth)} sonunda bitti` : client.fullName || TYPE_LABELS[client.type];

  return (
    <>
      <PageHeader
        title="Mükellefler"
        description={`${clients.length - endedCount} mükellef takip ediliyor. Kopyalamak için numaraya ya da şifreye dokunun.`}
        actions={
          <>
            <Button icon={FiUserPlus} onClick={onAdd}>Mükellef ekle</Button>
            <Button variant="outline" icon={FiUpload} onClick={onImport}>Excel’den aktar</Button>
            <Button variant="neutral" icon={FiLock} onClick={onPassword}>Şifremi değiştir</Button>
          </>
        }
      />
      {error ? (
        <div className="mb-4 space-y-2">
          <Alert tone="err">{error}</Alert>
          <Button variant="outline" onClick={() => void load()}>Tekrar dene</Button>
        </div>
      ) : null}
      <label className="group relative mb-3 block">
        <span className="sr-only">Mükellef ara</span>
        <FiSearch className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mükellef adı veya vergi no ara" className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-base outline-none transition focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm" />
      </label>

      <section className="rounded-lg border border-slate-300 bg-white">
        <table className="hidden w-full table-fixed border-separate border-spacing-0 text-[13px] xl:table">
          <colgroup>
            <col />
            <col className="w-[10%]" />
            {ACCESS.flatMap((group) => group.fields.map(([key]) => <col key={key} className={WIDTHS[key]} />))}
            <col className="w-[10%]" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-[#0f2a4d] text-white">
            <tr>
              <th scope="col" rowSpan={2} className={`${HEAD} rounded-tl-[7px] text-sm`}>Mükellef</th>
              <th scope="col" rowSpan={2} className={HEAD}>Vergi no</th>
              {ACCESS.map((group) => (
                <th key={group.title} scope="colgroup" colSpan={group.fields.length} className="border-b border-r border-white/15 p-0">
                  <a href={group.url} target="_blank" rel="noreferrer" title={group.link} className="flex min-h-8 items-center justify-center gap-2 px-2 font-medium hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white">
                    {group.title}<FiExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                </th>
              ))}
              <th scope="col" rowSpan={2} className="rounded-tr-[7px] px-2 text-right font-medium">Aylık ücret</th>
            </tr>
            <tr>
              {ACCESS.flatMap((group) => group.fields.map(([key, label]) => (
                <th key={key} scope="col" className={`${HEAD} text-xs text-white/80`}>{key === "sgkCode" ? <abbr title={label} className="no-underline">Kod</abbr> : label}</th>
              )))}
            </tr>
          </thead>
          <tbody>
            {list.map((client) => (
              <tr key={client.id} className="hover:bg-[#21579f]/[0.05]">
                <th scope="row" className={`${CELL} text-left font-normal`}>
                  <button type="button" title={subtitle(client)} onClick={() => onOpen(client.id)} className="flex min-h-8 w-full items-center gap-2 px-3 text-left hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{client.name}</span>
                    {client.endMonth ? <span className="shrink-0 text-xs text-slate-500">bitti</span> : null}
                  </button>
                </th>
                <td className={CELL}>{copyButton(client, "no", "Vergi no", client.taxNo || client.tckn, inTable)}</td>
                {ACCESS.flatMap((group) => group.fields.map(([key, label]) => (
                  <td key={key} className={CELL}>{copyButton(client, key, `${group.title} ${label.toLocaleLowerCase("tr")}`, secrets?.[client.id]?.[key], inTable)}</td>
                )))}
                <td className="border-b border-slate-200 px-1.5 text-right tabular-nums whitespace-nowrap">{client.fee ? formatAmount(client.fee) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <ul className="divide-y divide-slate-200 xl:hidden">
          {list.map((client) => (
            <li key={client.id} className="p-3">
              <button type="button" onClick={() => onOpen(client.id)} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{client.name}</span>
                  <span className="block truncate text-xs text-slate-500">{subtitle(client)}</span>
                </span>
                <FiChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
              </button>
              <dl className="mt-1 grid grid-cols-2 gap-1 text-sm sm:grid-cols-4">
                {[
                  { key: "no", short: "Vergi no", label: "Vergi no", value: client.taxNo || client.tckn },
                  ...ACCESS.flatMap((group, index) => group.fields.map(([key, label]) => ({
                    key,
                    short: `${index ? "SGK" : "GİB"} ${label.toLocaleLowerCase("tr")}`,
                    label: `${group.title} ${label.toLocaleLowerCase("tr")}`,
                    value: secrets?.[client.id]?.[key],
                  }))),
                ].filter((item) => item.value).map((item) => (
                  <div key={item.key} className="min-w-0 rounded-lg bg-slate-50">
                    <dt className="px-2 pt-1.5 text-xs text-slate-500">{item.short}</dt>
                    <dd>{copyButton(client, item.key, item.label, item.value, "block min-h-9 w-full break-all rounded-lg px-2 font-medium")}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        {list.length ? null : <EmptyState icon={FiUsers} title={query ? "Mükellef bulunamadı" : "Henüz mükellef yok"} description={query ? "Farklı bir ad ya da vergi no yazın." : "Excel’den aktarın ya da elle ekleyin."} />}
        {endedCount ? (
          <button type="button" onClick={() => setEnded((value) => !value)} className="min-h-11 w-full text-sm font-medium text-[#21579f] hover:bg-slate-50">
            {ended ? "Takibi bitenleri gizle" : `Takibi biten ${endedCount} mükellefi göster`}
          </button>
        ) : null}
      </section>
    </>
  );
}
