"use client";

import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { IconType } from "react-icons";
import { FiArrowLeft, FiCheck, FiChevronLeft, FiChevronRight, FiCopy, FiEdit2, FiExternalLink, FiKey, FiMail, FiMapPin, FiPhone } from "react-icons/fi";
import { formatAmount, messageOf } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Button, buttonClass, Card, IconButton } from "@/components/panel/ui";
import { daysLeft, loadSecrets, longDate, planMonths, SessionExpired, shortDate, TYPE_LABELS } from "@/components/yonetim/store";
import type { CellTarget } from "@/components/yonetim/OfficeBoard";
import {
  addMonths, dutiesAt, KIND_LABELS, KINDS, ledgerPeriod, monthLabel, MONTHS, obligationsOf, openMonths,
} from "@/lib/office/rules";
import { BOOK_LABELS, INVOICE_LABELS, receiptKey, type OfficeClient, type OfficeData, type Secrets } from "@/lib/office/types";

type Copy = (label: string, value: string) => void;

function Fact({ label, value, onCopy, wide = false }: { label: string; value: string; onCopy: Copy; wide?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd>
        {value ? (
          <button
            type="button"
            onClick={() => onCopy(label, value)}
            title={`${label} kopyala`}
            className="group -mx-2 flex min-h-10 max-w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-base font-semibold tabular-nums text-[#0f2a4d] transition hover:bg-[#21579f]/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25"
          >
            <span className="min-w-0 break-words">{value}</span>
            <FiCopy className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-[#21579f]" aria-hidden />
          </button>
        ) : (
          <span className="flex min-h-10 items-center text-sm text-slate-400">Yazılmamış</span>
        )}
      </dd>
    </div>
  );
}

/** Seçilerek girilen bilgi; kopyalanacak bir şey olmadığı için düz yazı. */
function Choice({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`flex min-h-10 items-center ${value ? "font-semibold text-[#0f2a4d]" : "text-sm text-slate-400"}`}>{value || "Seçilmemiş"}</dd>
    </div>
  );
}

/** Vergi levhası: mükellefin değişmeyen bilgileri, duvardaki belge gibi tek bakışta. */
function Plate({ client, data, onCopy, onEdit }: { client: OfficeClient; data: OfficeData; onCopy: Copy; onEdit: () => void }) {
  const month = data.today.slice(0, 7);
  const items = obligationsOf(client, month, data.marks, data.official).filter((item) => item.state !== "yok");
  const complete = items.length > 0 && items.every((item) => item.state === "onay");
  const waiting = items.filter((item) => item.state === "bekliyor").length;
  return (
    <section className="relative rounded-2xl border-2 border-[#0f2a4d] bg-white p-1.5 shadow-lg shadow-[#0f2a4d]/10">
      <div className="relative overflow-hidden rounded-xl border border-[#0f2a4d]/35 px-5 py-5 sm:px-8 sm:py-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-[#21579f]">
              {TYPE_LABELS[client.type]}
              {client.endMonth ? `, takibi ${monthLabel(client.endMonth)} sonunda bitti` : ""}
            </p>
            <h1 className="mt-1 break-words text-3xl font-semibold leading-tight tracking-tight text-[#0f2a4d] sm:text-4xl">{client.name}</h1>
            {client.fullName && client.fullName !== client.name ? (
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{client.fullName}</p>
            ) : null}
          </div>
          <Button variant="outline" icon={FiEdit2} onClick={onEdit} className="shrink-0">Düzenle</Button>
        </div>

        <dl className="mt-6 grid gap-x-8 gap-y-3 border-t border-[#0f2a4d]/15 pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <Choice label="Defter türü" value={client.bookType && BOOK_LABELS[client.bookType]} />
          <Choice label="Fatura" value={client.invoiceType && INVOICE_LABELS[client.invoiceType]} />
          <Fact label="Vergi numarası" value={client.taxNo} onCopy={onCopy} />
          <Fact label="TC kimlik numarası" value={client.tckn} onCopy={onCopy} />
          <Fact label="Ticaret sicil numarası" value={client.tradeNo} onCopy={onCopy} />
          <Fact label="Mersis numarası" value={client.mersis} onCopy={onCopy} />
          <Fact label="SGK işyeri sicil numarası" value={client.workplaces ?? ""} onCopy={onCopy} />
        </dl>

        <div className="mt-5 flex min-h-20 flex-wrap items-center justify-between gap-4 border-t border-[#0f2a4d]/15 pt-4">
          <ul className="space-y-1 text-sm text-slate-700">
            <ContactLine icon={FiMapPin} value={client.address} />
            <ContactLine icon={FiPhone} value={client.phone} href={`tel:${client.phone.replace(/[^\d+]/g, "")}`} />
            <ContactLine icon={FiMail} value={client.email} href={`mailto:${client.email}`} />
            {client.address || client.phone || client.email ? null : <li className="text-slate-400">Adres ve telefon yazılmamış</li>}
          </ul>
          {complete ? (
            <motion.p
              key={month}
              initial={{ scale: 1.7, opacity: 0, rotate: -14 }}
              animate={{ scale: 1, opacity: 1, rotate: -6 }}
              transition={{ type: "spring", stiffness: 320, damping: 18, delay: 0.25 }}
              className="rounded-lg border-[3px] border-emerald-700 px-4 py-1.5 text-center font-semibold leading-tight text-emerald-700"
            >
              {MONTHS[Number(month.slice(5)) - 1]} tamam
              <span className="block text-xs font-medium">{items.length} beyanname onaylı</span>
            </motion.p>
          ) : waiting ? (
            <p className="rounded-lg bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-950">
              {MONTHS[Number(month.slice(5)) - 1]} için {waiting} beyanname bekliyor
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function ContactLine({ icon: Icon, value, href }: { icon: IconType; value: string; href?: string }) {
  if (!value) {
    return null;
  }
  return (
    <li className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#21579f]" aria-hidden />
      {href ? <a href={href} className="hover:text-[#21579f] hover:underline">{value}</a> : <span className="max-w-xl">{value}</span>}
    </li>
  );
}

function MonthTasks({ client, data, month, onMonth, onPick, onSkip }: {
  client: OfficeClient;
  data: OfficeData;
  month: string;
  onMonth: (step: number) => void;
  onPick: (target: CellTarget) => void;
  onSkip: (target: CellTarget) => void;
}) {
  const items = obligationsOf(client, month, data.marks, data.official);
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{monthLabel(month)}</h2>
        </div>
        <div className="flex">
          <IconButton icon={FiChevronLeft} label="Önceki ay" onClick={() => onMonth(-1)} />
          <IconButton icon={FiChevronRight} label="Sonraki ay" onClick={() => onMonth(1)} />
        </div>
      </div>
      <ul className="mt-3 divide-y divide-slate-100">
        {items.map((item) => {
          const target = { client, month, kind: item.kind, obligation: item };
          // Muhtasarın döneminde bu mükellefe kesilen serbest meslek makbuzları.
          const span = item.kind !== "muhtasar" ? 0 : dutiesAt(client, month)?.muhtasar === "uc" ? 3 : 1;
          const slips = Array.from({ length: span }, (_, index) => addMonths(month, index - span)).flatMap((value) => {
            const amount = data.receipts[receiptKey(client.id, value)];
            return amount ? [`${MONTHS[Number(value.slice(5)) - 1]} ${formatAmount(amount)}`] : [];
          });
          const late = item.state === "bekliyor" && item.deadline < data.today;
          return (
            <li key={item.kind} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium">{KIND_LABELS[item.kind]}</p>
                {item.kind === "defter" && dutiesAt(client, month)?.defterAylik ? <p className="text-sm text-slate-500">{monthLabel(ledgerPeriod(month))} dönemi</p> : null}
                {item.extra ? <p className="text-sm text-slate-500">Bu ay için elle açıldı</p> : null}
                {span ? (
                  <p className={`text-sm ${slips.length ? "font-medium text-[#21579f]" : "text-slate-500"}`}>
                    {slips.length ? `Kesilen makbuz: ${slips.join(", ")}` : "Makbuz kesilmemiş"}
                  </p>
                ) : null}
                <p className={`text-sm ${late ? "font-medium text-red-700" : "text-slate-500"}`}>
                  {item.state === "onay" && item.approvedAt
                    ? `${shortDate(item.approvedAt)} günü işaretlendi`
                    : item.state === "yok"
                      ? "Bu ay verilmeyecek"
                      : `Son gün ${longDate(item.deadline)}, ${daysLeft(data.today, item.deadline)}`}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {item.state === "bekliyor" ? (
                  <>
                    <Button icon={FiCheck} onClick={() => onPick(target)}>Onaylandı</Button>
                    <button type="button" onClick={() => onSkip(target)} className="min-h-8 rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800">
                      Bu ay verilmeyecek
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPick(target)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium ${item.state === "onay" ? "bg-emerald-600 text-white hover:bg-emerald-700" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                  >
                    {item.state === "onay" ? <><FiCheck className="h-4 w-4" aria-hidden />Onaylı</> : "Verilmeyecek"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {items.length ? null : <p className="py-6 text-sm text-slate-500">Bu ay verilecek beyannamesi yok.</p>}
    </Card>
  );
}

function YearPlan({ client, data, month, onSelect }: { client: OfficeClient; data: OfficeData; month: string; onSelect: (month: string) => void }) {
  const months = planMonths(month, data.today);
  const nameOf = (value: string) => MONTHS[Number(value.slice(5)) - 1];
  const plan = months.map((value) => new Map(obligationsOf(client, value, data.marks, data.official).map((item) => [item.kind, item])));
  const latest = client.duties[client.duties.length - 1];
  const listed = KINDS.filter((kind) => openMonths(kind, client.type, latest).length > 0 || plan.some((items) => items.has(kind)));
  const never = KINDS.filter((kind) => !listed.includes(kind));
  return (
    <Card className="overflow-hidden">
      <div className="px-5 pt-5 sm:px-6">
        <h2 className="text-lg font-semibold">12 aylık plan</h2>
        <p className="mt-0.5 text-sm text-slate-500">{monthLabel(months[0])} ile {monthLabel(months[11])} arası. Aya dokununca o ayın listesi açılır.</p>
      </div>
      <TableScroll className="relative overflow-x-auto px-3 pb-4 pt-3 sm:px-4">
        <table className="w-full min-w-[500px] border-separate border-spacing-0 text-center text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white" />
              {months.map((value) => (
                <th key={value} scope="col" className="p-0 font-normal">
                  <button
                    type="button"
                    aria-pressed={value === month}
                    onClick={() => onSelect(value)}
                    className={`min-h-9 w-full rounded-t-lg text-sm ${value === month ? "bg-[#0f2a4d] font-semibold text-white" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    {nameOf(value).slice(0, 3)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {listed.map((kind) => (
              <tr key={kind}>
                <th scope="row" className="sticky left-0 whitespace-nowrap border-t border-slate-100 bg-white py-2.5 pl-2 pr-2 text-left font-medium">{KIND_LABELS[kind]}</th>
                {months.map((value, index) => {
                  const item = plan[index].get(kind);
                  const late = item?.state === "bekliyor" && item.deadline < data.today;
                  const label = !item ? "verilmiyor" : item.state === "onay" ? "onaylandı" : item.state === "yok" ? "verilmeyecek" : late ? "süresi geçti" : "verilecek";
                  return (
                    <td key={value} className={`border-t border-slate-100 ${value === month ? "bg-[#0f2a4d]/[0.06]" : ""}`}>
                      <span className="sr-only">{label}</span>
                      {item ? (
                        <span
                          aria-hidden
                          title={`${nameOf(value)}: ${label}, son gün ${shortDate(item.deadline)}`}
                          className={`mx-auto flex h-6 w-6 items-center justify-center rounded-md ${
                            item.state === "onay" ? "bg-emerald-600 text-white" : item.state === "yok" ? "bg-slate-200" : late ? "bg-red-600 text-white" : "border-2 border-[#21579f] bg-[#21579f]/10"
                          }`}
                        >
                          {item.state === "onay" ? <FiCheck className="h-4 w-4" /> : late ? "!" : null}
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className="border-t border-slate-100 px-5 py-3 text-sm text-slate-600 sm:px-6">
        {never.length ? `Tabi olmadıkları: ${never.map((kind) => KIND_LABELS[kind]).join(", ")}. Yanlışsa Düzenle’den açın.` : "Takip edilen bütün beyannamelere tabi."}
      </p>
    </Card>
  );
}

export const ACCESS: Array<{ title: string; url: string; link: string; fields: Array<[keyof Secrets, string]> }> = [
  {
    title: "Dijital Vergi Dairesi",
    url: "https://dijital.gib.gov.tr/portal/login",
    link: "Vergi dairesini aç",
    fields: [["gibUser", "Kullanıcı kodu"], ["gibPassword", "Şifre"]],
  },
  {
    title: "SGK e-Bildirge",
    url: "https://ebildirge.sgk.gov.tr/EBildirgeV2",
    link: "e-Bildirge’yi aç",
    fields: [["sgkUser", "Kullanıcı adı"], ["sgkCode", "İşyeri kodu"], ["sgkSystem", "Sistem şifresi"], ["sgkWorkplace", "İşyeri şifresi"]],
  },
];

function Access({ client, onCopy, onEdit, onExpired }: {
  client: OfficeClient;
  onCopy: Copy;
  onEdit: () => void;
  onExpired: () => void;
}) {
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const [error, setError] = useState("");
  const expired = useRef(onExpired);
  useEffect(() => { expired.current = onExpired; });

  useEffect(() => {
    let active = true;
    loadSecrets(client.id).then(
      (value) => active && setSecrets(value),
      (cause) => {
        if (!active) {
          return;
        }
        if (cause instanceof SessionExpired) {
          expired.current();
        }
        setError(messageOf(cause));
      },
    );
    return () => { active = false; };
  }, [client.id]);

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><FiKey className="h-5 w-5 text-[#21579f]" aria-hidden />Giriş bilgileri</h2>
        <Button variant="neutral" onClick={onEdit} icon={FiEdit2}>Değiştir</Button>
      </div>
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        {ACCESS.map((group) => (
          <div key={group.title}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-medium">{group.title}</h3>
              <a href={group.url} target="_blank" rel="noreferrer" className={`${buttonClass("neutral")} !min-h-9 !px-3 !py-1.5`}>
                {group.link}<FiExternalLink className="h-4 w-4" aria-hidden />
              </a>
            </div>
            <ul className="mt-2 divide-y divide-slate-100">
              {group.fields.map(([key, label]) => (
                <li key={key} className="flex min-h-12 items-center justify-between gap-3">
                  <span className="text-sm text-slate-500">{label}</span>
                  {secrets ? (
                    secrets[key] ? (
                      <button type="button" onClick={() => onCopy(label, secrets[key])} title={`${label} kopyala`} className="group flex min-h-10 min-w-0 items-center gap-2 rounded-lg px-2 font-semibold text-[#0f2a4d] hover:bg-[#21579f]/10">
                        <span className="min-w-0 break-all">{secrets[key]}</span>
                        <FiCopy className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#21579f]" aria-hidden />
                      </button>
                    ) : <span className="text-sm text-slate-400">Yazılmamış</span>
                  ) : <span className="text-sm text-slate-400">{error ? "Okunamadı" : "Yükleniyor"}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-500">Şifrelenmiş olarak saklanır. Kopyalamak için üstüne dokunun.</p>
    </Card>
  );
}

export default function ClientCard({ client, data, month, onMonth, onBack, onPick, onSkip, onEdit, onEditSecrets, secretsVersion, onNotice, onExpired }: {
  client: OfficeClient;
  data: OfficeData;
  month: string;
  onMonth: (month: string) => void;
  onBack: () => void;
  onPick: (target: CellTarget) => void;
  onSkip: (target: CellTarget) => void;
  onEdit: () => void;
  onEditSecrets: () => void;
  secretsVersion: number;
  onNotice: (message: string) => void;
  onExpired: () => void;
}) {
  const copy: Copy = (label, value) => {
    navigator.clipboard.writeText(value).then(
      () => onNotice(`${label} kopyalandı`),
      () => onNotice("Kopyalanamadı, elle seçip kopyalayın"),
    );
  };
  const step = (count: number) => onMonth(addMonths(month, count));
  const duties = dutiesAt(client, month);
  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-2 rounded-lg pr-3 text-sm font-medium text-slate-600 hover:text-[#21579f]">
        <FiArrowLeft className="h-4 w-4" aria-hidden />Geri
      </button>
      <Plate client={client} data={data} onCopy={copy} onEdit={onEdit} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <MonthTasks client={client} data={data} month={month} onMonth={step} onPick={onPick} onSkip={onSkip} />
        <YearPlan client={client} data={data} month={month} onSelect={onMonth} />
      </div>
      <Access key={`${client.id}-${secretsVersion}`} client={client} onCopy={copy} onEdit={onEditSecrets} onExpired={onExpired} />
      <Card className="grid gap-5 p-5 sm:grid-cols-[auto_auto_auto_1fr] sm:gap-10 sm:p-6">
        <div>
          <h2 className="text-sm text-slate-500">Aylık ücret</h2>
          <p className="mt-1 text-xl font-semibold tabular-nums">{client.fee ? formatAmount(client.fee) : "Yazılmamış"}</p>
        </div>
        <div>
          <h2 className="text-sm text-slate-500">Yıllık e-Defter ücreti</h2>
          <p className="mt-1 text-xl font-semibold tabular-nums">{client.ledgerFee ? formatAmount(client.ledgerFee) : "Yazılmamış"}</p>
        </div>
        <div>
          <h2 className="text-sm text-slate-500">Sermaye</h2>
          <p className="mt-1 text-xl font-semibold tabular-nums">{client.capital ? formatCapital(client.capital) : "Yazılmamış"}</p>
        </div>
        <div className="min-w-0">
          <h2 className="text-sm text-slate-500">Not</h2>
          <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed">{client.note || "Not yok"}</p>
        </div>
      </Card>
      {duties ? null : <p className="text-sm text-slate-500">Bu mükellef {monthLabel(month)} ayında takip edilmiyor.</p>}
    </div>
  );
}

const formatCapital = (value: string) =>
  /^\d+$/.test(value) ? `${Number(value).toLocaleString("tr-TR")} TL` : value;

