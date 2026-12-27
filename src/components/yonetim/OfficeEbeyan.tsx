"use client";

import { useMemo, useState } from "react";
import { FiArrowLeft, FiCheck, FiMail, FiTrash2 } from "react-icons/fi";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, PageHeader } from "@/components/panel/ui";
import { mailDifferences } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import {
  compareFilings, DIFFERENCE_TITLES, DIFFERENCE_TYPES, mergePaste, readPaste, WAITING_TITLE,
  type Item, type Pasted,
} from "@/lib/office/ebeyan";
import { KIND_LABELS, monthLabel } from "@/lib/office/rules";
import type { OfficeData } from "@/lib/office/types";

const NOTES = {
  eksik: "Başka bir kullanıcının verdiği beyanname bu listede çıkmaz. e-Beyan’da mükellefi seçip bakın.",
  isaretsiz: "",
  kapali: "Mükellefin kartındaki beyanname seçimlerine bakın.",
};

export default function OfficeEbeyan({ data, onBack, onOpenClient, onApprove, onNotice, onFail }: {
  data: OfficeData;
  onBack: () => void;
  onOpenClient: (id: string, month: string) => void;
  onApprove: (items: Item[]) => void;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [pasted, setPasted] = useState<Pasted | null>(null);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const mail = useSubmit(onFail);
  const result = useMemo(() => pasted && compareFilings(pasted.filings, data.clients, data.people, data.marks), [pasted, data]);

  function read(value: string) {
    const next = readPaste(value);
    if (next.filings.length) {
      setPasted((old) => mergePaste(old, next));
      setText("");
      setProblem("");
    } else {
      setText(value);
      setProblem(value.trim() ? "Bu metinde beyanname bulunamadı. e-Beyan’daki Beyannameler sayfasının tamamını kopyalayın." : "");
    }
  }

  const missing = pasted?.total ? pasted.total - pasted.filings.length : 0;
  const count = result ? result.differences.length + result.strangers.length : 0;
  return (
    <>
      <button type="button" onClick={onBack} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[#21579f]">
        <FiArrowLeft className="h-4 w-4" aria-hidden />Beyannameler
      </button>
      <PageHeader
        title="e-Beyan ile karşılaştır"
        actions={pasted ? <Button variant="neutral" icon={FiTrash2} onClick={() => { setPasted(null); setProblem(""); mail.setError(""); }}>Listeyi temizle</Button> : undefined}
      />

      <section className="mb-5 rounded-lg border border-slate-300 bg-white p-4 sm:p-5">
        {pasted ? null : (
          <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
            <li>e-Beyan’da <strong className="font-semibold">Onaylanan Beyannameler</strong> kutusuna girin.</li>
            <li>Listenin altındaki <strong className="font-semibold">Görüntülenen Satır Sayısı</strong>’nı 100 yapın.</li>
            <li>Sayfada boş bir yere tıklayın, <strong className="font-semibold">Ctrl + A</strong>, sonra <strong className="font-semibold">Ctrl + C</strong> yapın.</li>
            <li>Aşağıdaki kutuya tıklayıp <strong className="font-semibold">Ctrl + V</strong> yapın.</li>
          </ol>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">{pasted ? "Listenin sonraki sayfası varsa onu da yapıştırın" : "e-Beyan listesi"}</span>
          <textarea
            value={text}
            onChange={(event) => read(event.target.value)}
            rows={pasted ? 1 : 4}
            placeholder={pasted ? "Buraya yapıştırın" : "Kopyaladığınız listeyi buraya yapıştırın"}
            className="block w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-base outline-none transition placeholder:text-slate-400 focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15"
          />
        </label>
        {problem ? <div className="mt-3"><Alert tone="err">{problem}</Alert></div> : null}
        {pasted ? <p className="mt-3 text-sm text-slate-600">{pasted.filings.length} beyanname okundu. Liste kaydedilmez, sayfa yenilenince silinir.</p> : null}
      </section>

      {pasted && result ? (
        <div className="space-y-5">
          {missing > 0 ? (
            <Alert tone="warn">e-Beyan’da {pasted.total} beyanname var, {missing} tanesi yapıştırılmadı. Kalan sayfaları da yapıştırın, yoksa verilmiş olanlar eksik görünür.</Alert>
          ) : null}
          {result.covered.length ? null : <Alert tone="warn">Listede panelde takip edilen onaylı bir beyanname yok, karşılaştırılacak bir şey bulunamadı.</Alert>}
          {result.covered.length ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-lg font-semibold">{count ? `${count} fark var` : "Fark yok"}<span className="ml-2 text-sm font-normal text-slate-600">{result.same} beyanname ikisinde de onaylı</span></h2>
              {count || result.waiting.length ? (
                <Button variant="outline" icon={FiMail} busy={mail.busy} onClick={() => { let to = ""; void mail.run(async () => { to = (await mailDifferences(pasted.filings)).to; }, () => onNotice(`${to} adresine gönderildi`)); }}>
                  Sonucu mail at
                </Button>
              ) : null}
            </div>
          ) : null}
          {mail.error ? <Alert tone="err">{mail.error}</Alert> : null}

          {DIFFERENCE_TYPES.map((type) => {
            const items = result.differences.filter((item) => item.type === type);
            return items.length ? (
              <ItemTable
                key={type}
                title={DIFFERENCE_TITLES[type]}
                note={NOTES[type]}
                tone={type === "eksik" ? "bg-red-50 text-red-900" : "bg-amber-50 text-amber-950"}
                items={items}
                onOpen={onOpenClient}
                onApprove={type === "eksik" ? undefined : onApprove}
              />
            ) : null;
          })}
          {result.waiting.length ? <ItemTable title={WAITING_TITLE} note="" tone="bg-slate-100 text-slate-800" items={result.waiting} onOpen={onOpenClient} /> : null}
          <Names title="e-Beyan’da var, panelde bulunamadı" note="Panelde kayıtlı değil ya da kartındaki vergi numarası farklı." names={result.strangers} />
          <Names title="Vergi numarası olmadığı için bakılamadı" note="Kartlarına vergi numarasını yazın." names={result.unnumbered} />
          <Names title="Beyannamesi panelde takip edilmeyenler" note="Yalnızca E-SMM listesinde kayıtlılar, fark sayılmadı." names={result.untracked} />
          {result.covered.length ? (
            <p className="text-sm leading-relaxed text-slate-600">
              Karşılaştırılanlar: {result.covered.map(({ kind, month }) => `${monthLabel(month)} ${KIND_LABELS[kind]}`).join(", ")}.
              {result.skipped.length ? ` Listede hiç geçmediği için bakılmayanlar: ${result.skipped.map((kind) => KIND_LABELS[kind]).join(", ")}.` : ""}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function ItemTable({ title, note, tone, items, onOpen, onApprove }: {
  title: string;
  note: string;
  tone: string;
  items: Item[];
  onOpen: (id: string, month: string) => void;
  onApprove?: (items: Item[]) => void;
}) {
  const cell = "border-b border-r border-slate-200 px-3 last:border-r-0";
  return (
    <section className="overflow-hidden rounded-lg border border-slate-300 bg-white">
      <header className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 ${tone}`}>
        <div className="min-w-0">
          <h3 className="font-semibold">{title} ({items.length})</h3>
          {note ? <p className="mt-0.5 text-sm">{note}</p> : null}
        </div>
        {onApprove && items.length > 1 ? <Button icon={FiCheck} onClick={() => onApprove(items)}>Hepsini onaylandı yap</Button> : null}
      </header>
      <TableScroll>
        <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="bg-[#0f2a4d] text-left text-white">
              {["Mükellef", "Beyanname", "Liste ayı", ...(onApprove ? [""] : [])].map((label) => <th key={label} scope="col" className="border-r border-white/15 px-3 py-2 font-medium last:border-r-0">{label || <span className="sr-only">İşlem</span>}</th>)}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={`${item.clientId}${item.month}${item.kind}`} className="hover:bg-[#21579f]/[0.06]">
                <th scope="row" className={`${cell} text-left font-medium`}>
                  <button type="button" onClick={() => onOpen(item.clientId, item.month)} className="min-h-10 w-full text-left hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#21579f]">{item.name}</button>
                </th>
                <td className={cell}>{KIND_LABELS[item.kind]}</td>
                <td className={cell}>{monthLabel(item.month)}</td>
                {onApprove ? (
                  <td className={`${cell} w-40 text-right`}>
                    <button type="button" onClick={() => onApprove([item])} aria-label={`${item.name}, ${KIND_LABELS[item.kind]}: onaylandı yap`} className="min-h-10 font-medium text-[#21579f] hover:underline">Onaylandı yap</button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </section>
  );
}

function Names({ title, note, names }: { title: string; note: string; names: string[] }) {
  return names.length ? (
    <section className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm">
      <h3 className="font-semibold">{title} ({names.length})</h3>
      <p className="mt-0.5 text-slate-600">{note}</p>
      <p className="mt-2 leading-relaxed">{names.join(", ")}</p>
    </section>
  ) : null;
}
