"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiFileText, FiPlus, FiRotateCcw, FiSend, FiUpload, FiX } from "react-icons/fi";
import { formatDate, messageOf } from "@/lib/masraf-store";
import { Alert, Button, buttonClass, Card, EmptyState, Modal, PageHeader, SelectField, Spinner } from "@/components/panel/ui";
import MailEditor from "@/components/yonetim/MailEditor";
import { EmailCell } from "@/components/yonetim/OfficeMail";
import { loadCari, loadSlips, saveClient, saveSlipTemplate, sendSlips } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import { isEmail, type CariSettings, type MailText } from "@/lib/office/cari";
import { addMonths, dutiesAt, monthLabel } from "@/lib/office/rules";
import { clientsInSlip, DEFAULT_SLIPS, digestOf, dueInSlip, hasWorkplace, kindInSlip, periodInSlip, SLIP_DATE_KEYS, workplaceInSlip, MAX_SLIP_BYTES, MAX_SLIPS, samplePdf, SLIP_FILES, SLIP_KINDS, SLIP_LABELS, slipDates, slipMail, slipProblem, slipValues,
  type Slip, type SlipData, type SlipDates, type SlipKind, type SlipPeriod, type SlipTemplates } from "@/lib/office/slips";
import type { OfficeClient, OfficeData } from "@/lib/office/types";
import { isPdfFile } from "@/lib/upload-files";

/** note: mükellef neden kendiliğinden bulunamadı. code: tahakkuktan okunan tür, kind: seçilen tür; boşsa ek dosyadır. */
type Item = { digest: string; file: File; clientId: string; note: string; found: string[]; code: SlipKind | ""; kind: SlipKind | "";
  /** Dosyada yazanlar; okunamadıysa boş. */
  period: SlipPeriod | null; due: string; workplace: string };
/** Bir mail: bir mükellefin aynı türdeki tahakkukları ve ekleri. hints: göndermeyi engellemeyen uyarılar. from: tahakkukta yazan dönemin ilk ayı. */
type Group = { key: string; client: OfficeClient; kind: SlipKind; items: Item[]; sent: Slip | undefined; problem: string; hints: string[];
  slot: string; period: string; from: string | undefined; dates: SlipDates };
type Info = SlipData & { settings: CariSettings };
const DATE_LABELS: Record<keyof SlipDates, string> = { muhtasar: "Muhtasar", sgk: "SGK", kdv: "KDV", gecici: "Geçici vergi" };
/** Son ödeme günü geçmişse uyarı. */
const overdue = (kind: SlipKind, dates: SlipDates, today: string) => {
  const late = SLIP_DATE_KEYS[kind].filter((key) => dates[key] < today);
  return late.length ? [`Son ödeme günü geçmiş: ${late.map((key) => `${DATE_LABELS[key]} ${formatDate(dates[key])}`).join(", ")}`] : [];
};
const ACCEPT = ".pdf,.xls,.xlsx,.doc,.docx";

/** Tahakkuk PDF'leri yüklenir, içindeki vergi numarasından mükellef bulunur ve herkese kendi tahakkuku mail ile gider. */
export default function OfficeSlips({ data, onReload, onNotice, onFail }: {
  data: OfficeData;
  onReload: () => Promise<void>;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [reading, setReading] = useState(false);
  /** Elle seçilen dönemler. */
  const [periods, setPeriods] = useState<Record<string, string>>({});
  const [again, setAgain] = useState<string[]>([]);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [dialog, setDialog] = useState<"send" | "text" | null>(null);

  const load = useCallback(async () => {
    try {
      const [slips, cari] = await Promise.all([loadSlips(), loadCari()]);
      setInfo({ ...slips, settings: cari.settings });
      setError("");
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
  }, [onFail]);
  useEffect(() => void load(), [load]);

  if (!info) {
    return error ? (
      <Card><EmptyState icon={FiSend} title="Tahakkuk bölümü açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>;
  }

  /** target: dosya doğrudan bu maile eklenir. */
  async function add(files: File[], target?: Group) {
    setReading(true);
    setError("");
    const skipped: string[] = [];
    const next: Item[] = [];
    const texts: Array<{ digest: string; file: File; text: string | null }> = [];
    for (const file of files) {
      if (!SLIP_FILES.test(file.name) || file.size > MAX_SLIP_BYTES) {
        skipped.push(file.name);
        continue;
      }
      const digest = await digestOf(file);
      if (![...items, ...texts].some((item) => item.digest === digest)) {
        texts.push({ digest, file, text: await textOfFile(file).catch(() => null) });
      }
    }
    // Pusula ve bordroda hem vergi hem işyeri numarası yazar; SGK belgeleri buradan öğrenilen numarayla bulunur.
    const clients = data.clients.map((client) => ({ ...client }));
    const learned = new Set<OfficeClient>();
    for (const { text } of texts) {
      const workplace = workplaceInSlip(text ?? "");
      const [owner, ...others] = workplace ? clientsInSlip(text ?? "", clients) : [];
      if (owner && !others.length && !clients.some((client) => hasWorkplace(client, workplace))) {
        owner.workplaces = [owner.workplaces, workplace].filter(Boolean).join(", ");
        learned.add(owner);
      }
    }
    for (const { digest, file, text } of texts) {
      const found = text ? clientsInSlip(text, clients) : [];
      const code = text ? kindInSlip(text) : "";
      const workplace = workplaceInSlip(text ?? "");
      next.push({
        digest, file, found: found.map((client) => client.id), clientId: target?.client.id ?? (found.length === 1 ? found[0].id : ""),
        code, kind: target?.kind ?? code, period: text ? periodInSlip(text) : null, due: text && code ? dueInSlip(text) : "", workplace,
        note: found.length > 1 ? `Dosyada birden çok mükellefin numarası var: ${found.map((client) => client.name).join(", ")}`
          : /\.docx?$/i.test(file.name) ? "Word dosyasının mükellefini siz seçin" : text === null ? "Dosya okunamadı"
          : workplace ? "Bu SGK işyeri numarası henüz kayıtlı değil. Pusulayı ya da bordroyu da yükleyin veya mükellefi seçin"
          : text.trim() ? "Dosyada listenizdeki bir vergi numarası yok" : "Dosya taranmış resim, içindeki yazı okunamıyor",
      });
    }
    setItems((value) => [
      ...value.map((item) => {
        const owner = item.clientId || !item.workplace ? undefined : [...learned].find((client) => hasWorkplace(client, item.workplace));
        return owner ? { ...item, clientId: owner.id, found: [owner.id] } : item;
      }),
      ...next,
    ]);
    setReading(false);
    if (learned.size) {
      try {
        for (const client of learned) {
          await saveClient(client);
        }
        await onReload();
        onNotice(`SGK işyeri numarası karta kaydedildi: ${[...learned].map((client) => client.name).join(", ")}`);
      } catch (cause) {
        onFail(cause);
        setError(`SGK işyeri numarası karta kaydedilemedi. ${messageOf(cause)}`);
      }
    }
    if (skipped.length) {
      setError(`Eklenmedi: ${skipped.join(", ")}. 4 MB'tan küçük PDF, Excel ve Word dosyası yüklenir.`);
    }
  }

  function addSamples() {
    const samples = data.clients.slice(0, 4);
    const month = lastMonth.split("-").reverse().join("/");
    const due = slipDates(lastMonth, data.official);
    void add([
      ...samples.flatMap((client) => ([["KDV tahakkuk", `0015 0,00 ${formatDate(due.kdv).replaceAll(".", "/")} KDV`], ["Muhtasar tahakkuk", `0003 0,00 ${formatDate(due.muhtasar).replaceAll(".", "/")} STPJ`], ["ücret bordrosu", ""]] as const).slice(0, client.type === "ŞAHIS" ? 1 : 3).map(([title, code]) =>
        samplePdf(`${client.name} ${title}.pdf`, ["ORNEK BELGE", `${month}-${month}`, code, `Vergi No: ${client.taxNo}`]))),
      samplePdf("Bilinmeyen tahakkuk.pdf", ["ORNEK TAHAKKUK FISI", "Vergi No: 9999999999"]),
    ]);
  }

  const assign = (digest: string, clientId: string) => setItems((value) => value.map((item) => (item.digest === digest ? { ...item, clientId } : item)));
  const remove = (digest: string) => setItems((value) => value.filter((item) => item.digest !== digest));
  const lastMonth = addMonths(data.today.slice(0, 7), -1);
  const unknown = items.filter((item) => !item.clientId);
  const groups = data.clients.flatMap((client): Group[] => {
    const own = items.filter((item) => item.clientId === client.id);
    // Bordro, pusula ve SGK belgelerinde vergi kodu yoktur; muhtasar maili varsa onunla gider.
    const rest: SlipKind = own.some((item) => item.kind === "muhtasar") ? "muhtasar" : "genel";
    return SLIP_KINDS.flatMap((kind) => {
      const files = own.filter((item) => (item.kind || rest) === kind);
      if (!files.length) {
        return [];
      }
      const text = info.templates[kind].body.toLocaleLowerCase("tr");
      const lead = files.find((item) => item.code === kind && item.period) ?? files.find((item) => item.period);
      const read = lead?.period ?? null;
      const slot = `${client.id}|${kind}|${read?.to ?? ""}`;
      const period = periods[slot] ?? read?.to ?? lastMonth;
      // Dönem elle değiştirildiyse tahakkuktaki vade o döneme ait değildir.
      const source = read?.to === period ? lead : undefined;
      const dates = slipDates(period, data.official);
      if (source?.due && source.code === kind && kind !== "genel") {
        dates[kind] = source.due;
      }
      const strays = read ? files.flatMap((item) => (item.period && (item.period.to < read.from || item.period.from > read.to) ? [item.period.to] : [])) : [];
      return [{
        key: `${client.id}|${kind}`, client, kind, items: files, slot, period, from: source?.code === "muhtasar" ? source.period?.from : undefined, dates,
        sent: info.slips.find((slip) => slip.clientId === client.id && slip.status !== "hata" && files.some((item) => item.digest === slip.digest)),
        problem: !isEmail(client.email) ? "E-posta adresini yazın"
          : files.length > MAX_SLIPS || files.reduce((sum, item) => sum + item.file.size, 0) > MAX_SLIP_BYTES ? `Bir mailde en çok ${MAX_SLIPS} dosya ve 4 MB gider` : "",
        hints: [
          ...(!read && !periods[slot] ? ["Dosyada dönem yazmıyor, seçili ayı kontrol edin"] : []),
          ...(read && strays.length ? [`Farklı ayların dosyaları var: ${[...new Set([read.to, ...strays])].sort().map(monthLabel).join(", ")}`] : []),
          ...(kind !== "muhtasar" ? []
            : dutiesAt(client, addMonths(period, 1))?.sgk === false ? ["Bu mükellefte SGK yok, göndermeden metne bakın"]
            : text.includes("bordro") && files.every((item) => item.code) ? ["Metinde bordro ekte yazıyor, bordroyu ekleyin"] : []),
        ],
      }];
    });
  });
  const ready = groups.filter((group) => !group.problem && (!group.sent || again.includes(group.key)));
  const setKind = (group: Group, kind: SlipKind) =>
    setItems((value) => value.map((item) => (group.items.some((own) => own.digest === item.digest) ? { ...item, kind } : item)));

  async function saveEmail(client: OfficeClient, email: string) {
    try {
      await saveClient({ ...client, email });
      await onReload();
      onNotice(`${client.name}: e-posta adresi kaydedildi`);
    } catch (cause) {
      onFail(cause);
      setError(`${client.name}: adres kaydedilemedi. ${messageOf(cause)}`);
    }
  }

  const nameOf = (id: string) => data.clients.find((client) => client.id === id)?.name ?? "";
  const months = Array.from({ length: 13 }, (_, index) => addMonths(data.today.slice(0, 7), -index));
  return (
    <>
      <PageHeader title="Tahakkuk gönder" description="Tahakkuk PDF’lerini yükleyin. Panel mükellefi, dönemi ve gidecek maili dosyanın içinden okur." />
      {info.mailReady ? null : <div className="mb-4"><Alert tone="warn">Sitenin e-posta hesabı henüz tanımlı değil. Tanımlanana kadar hiçbir mail gitmez.</Alert></div>}
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}

      <Card className="p-4 sm:p-5">
        <label
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); void add([...event.dataTransfer.files]); }}
          className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 px-4 py-6 text-center transition-colors hover:border-[#21579f] hover:bg-[#21579f]/5 focus-within:border-[#21579f]"
        >
          {reading ? <Spinner className="h-7 w-7 text-[#21579f]" /> : <FiUpload className="h-7 w-7 text-[#21579f]" aria-hidden />}
          <span className="font-semibold">{reading ? "Dosyalar okunuyor" : "Tahakkuk PDF’lerini seçin"}</span>
          <span className="text-sm text-slate-600">Hepsini birden seçebilirsiniz. Bordro ve ücret pusulasını da ekleyebilirsiniz.</span>
          <input
            type="file" accept={ACCEPT} multiple disabled={reading} className="sr-only"
            onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ""; void add(files); }}
          />
        </label>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setDialog("text")}>Mail metinlerini düzenle</Button>
          {info.demo ? <Button variant="outline" disabled={reading} onClick={addSamples}>Örnek tahakkuk ekle</Button> : null}
        </div>
      </Card>

      {unknown.length ? (
        <Card className="mt-4 border-amber-300 p-4 sm:p-5">
          <h2 className="font-semibold">Mükellefini siz seçin ({unknown.length})</h2>
          <ul className="mt-2 divide-y divide-slate-200">
            {unknown.map((item) => (
              <li key={item.digest} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_16rem_auto]">
                <div className="col-span-2 min-w-0 sm:col-span-1"><FileLink file={item.file} /><p className="text-sm text-amber-900">{item.note}</p></div>
                <select aria-label={`${item.file.name} mükellefi`} value="" onChange={(event) => assign(item.digest, event.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                  <option value="">Mükellef seçin</option>
                  {(item.found.length ? data.clients.filter((client) => item.found.includes(client.id)) : data.clients).map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
                </select>
                <RemoveButton name={item.file.name} onClick={() => remove(item.digest)} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {groups.length ? (
        <Card className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 sm:px-5">
            <h2 className="font-semibold">Gönderilecekler ({ready.length})</h2>
            <Button icon={FiSend} disabled={!ready.length || !info.mailReady || reading} onClick={() => setDialog("send")}>{ready.length ? `${ready.length} mail gönder` : "Gönder"}</Button>
          </div>
          <ul className="divide-y divide-slate-200">
            {groups.map((group) => {
              const { key, client, kind, items: own, sent, problem, period, dates } = group;
              const hints = [...group.hints, ...overdue(kind, dates, data.today)];
              return (
                <li key={key} className="grid gap-x-5 gap-y-3 p-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_17rem_13rem] lg:items-start">
                  <div className="min-w-0">
                    <p className="font-semibold">{client.name}</p>
                    <div className="flex flex-wrap gap-x-2">
                      <select aria-label={`${client.name} mail türü`} value={kind} onChange={(event) => setKind(group, event.target.value as SlipKind)} className="my-1 h-9 max-w-full rounded-lg border border-slate-300 bg-white px-2 text-sm">
                        {SLIP_KINDS.map((value) => <option key={value} value={value}>{SLIP_LABELS[value]}</option>)}
                      </select>
                      <select aria-label={`${client.name} dönemi`} value={period} onChange={(event) => { const { value } = event.target; setPeriods((current) => ({ ...current, [group.slot]: value })); }} className="my-1 h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm">
                        {(months.includes(period) ? months : [period, ...months]).map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}
                      </select>
                    </div>
                    {SLIP_DATE_KEYS[kind].length ? <p className="py-1 text-sm text-slate-600">Son ödeme: {SLIP_DATE_KEYS[kind].map((item) => `${SLIP_DATE_KEYS[kind].length > 1 ? `${DATE_LABELS[item]} ` : ""}${formatDate(dates[item])}`).join(", ")}</p> : null}
                    <ul>{own.map((item) => {
                      const other = item.found.length && !item.found.includes(client.id) ? nameOf(item.found[0]) : "";
                      return (
                        <li key={item.digest}>
                          <span className="flex items-center gap-1">
                            <FileLink file={item.file} />
                            <RemoveButton name={item.file.name} onClick={() => remove(item.digest)} />
                          </span>
                          {other ? <span className="block text-sm font-medium text-red-700">Dikkat: bu dosyada {other} mükellefinin numarası var</span> : null}
                        </li>
                      );
                    })}</ul>
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#21579f] focus-within:text-[#21579f]">
                      <FiPlus className="h-4 w-4" aria-hidden />Bu maile dosya ekle
                      <input type="file" accept={ACCEPT} multiple disabled={reading} className="sr-only" onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ""; void add(files, group); }} />
                    </label>
                  </div>
                  <div className="overflow-hidden rounded-lg border border-slate-300"><EmailCell key={client.email} value={client.email} label={`${client.name} e-posta adresi`} onSave={(email) => void saveEmail(client, email)} /></div>
                  <div className="text-sm lg:pt-2.5">
                    {failed[key] ? <p className="text-red-700">{failed[key]}</p>
                      : sent ? (
                        <>
                          {sent.status === "gonderildi"
                            ? <p className="font-medium text-emerald-700">{formatDate(sent.at.slice(0, 10))} günü gönderildi</p>
                            : <p className="text-amber-900">Yarım kaldı, mail gitmiş de olabilir</p>}
                          <label className="mt-1 flex items-center gap-2 text-slate-700">
                            <input type="checkbox" checked={again.includes(key)} onChange={(event) => setAgain((value) => (event.target.checked ? [...value, key] : value.filter((id) => id !== key)))} className="h-4 w-4 accent-[#21579f]" />
                            Tekrar gönder
                          </label>
                        </>
                      ) : problem ? <p className="text-amber-900">{problem}</p> : <p className="text-slate-600">Hazır</p>}
                    {sent ? null : hints.map((hint) => <p key={hint} className="mt-1 text-amber-900">{hint}</p>)}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {info.slips.length ? (
        <Card className="mt-4 p-4 sm:p-5">
          <h2 className="font-semibold">Son gönderilenler</h2>
          <ul className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto text-sm">
            {info.slips.slice(0, 100).map((slip) => (
              <li key={`${slip.clientId}${slip.digest}`} className="flex flex-wrap justify-between gap-x-4 py-2">
                <span className="min-w-0 break-words"><strong className="font-medium">{nameOf(slip.clientId)}</strong> {slip.name}</span>
                <span className={slip.status === "gonderildi" ? "text-slate-600" : "text-red-700"}>{monthLabel(slip.month)}, {formatDate(slip.at.slice(0, 10))}{slip.status === "gonderildi" ? "" : slip.status === "hata" ? ", gitmedi" : ", sonucu belli değil"}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {createPortal(
        <AnimatePresence>
          {dialog === "text" ? (
            <TextForm key="text" info={info} client={groups[0]?.client ?? data.clients[0]} first={groups[0]?.kind ?? "muhtasar"} month={groups[0]?.period ?? lastMonth} dates={groups[0]?.dates ?? slipDates(lastMonth, data.official)} onClose={() => setDialog(null)} onFail={onFail} onSaved={(templates) => { setInfo({ ...info, templates }); setDialog(null); onNotice("Mail metinleri kaydedildi"); }} />
          ) : dialog === "send" ? (
            <SendForm
              key="send" groups={ready} info={info} today={data.today} again={again} onFail={onFail}
              onClose={(result) => {
                setDialog(null);
                if (result) {
                  setFailed(result.failed);
                  setAgain((value) => value.filter((id) => !result.sent.includes(id)));
                  onNotice(`${result.sent.length} mail gönderildi`);
                  void load();
                }
              }}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

async function textOfFile(file: File) {
  if (isPdfFile(file)) {
    return (await import("@/lib/pdf-pages")).pdfText(file);
  }
  return /\.xlsx?$/i.test(file.name) ? (await import("@/lib/office/excel-text")).excelText(file) : "";
}

/** Göndermeden önce dosyaya bakılabilsin. */
function FileLink({ file }: { file: File }) {
  function open() {
    const url = URL.createObjectURL(file);
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return (
    <button type="button" onClick={open} className="flex min-h-9 min-w-0 items-center gap-1.5 text-left text-sm text-[#21579f] hover:underline">
      <FiFileText className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 break-all">{file.name}</span>
    </button>
  );
}

function RemoveButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={`${name} listeden çıkar`} onClick={onClick} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-red-700">
      <FiX className="h-4 w-4" aria-hidden />
    </button>
  );
}

const SAMPLE_CLIENT = { name: "Mükellefin unvanı", fullName: "", type: "LTD" as const, duties: [], endMonth: null };

function TextForm({ info, client = SAMPLE_CLIENT, first, month, dates, onSaved, onClose, onFail }: {
  info: Info; client: Parameters<typeof slipValues>[0] | undefined; first: SlipKind; month: string; dates: SlipDates;
  onSaved: (templates: SlipTemplates) => void; onClose: () => void; onFail: (cause: unknown) => void;
}) {
  const [forms, setForms] = useState(info.templates);
  const [kind, setKind] = useState(first);
  /** Varsayılana dönünce kutular yeniden çizilsin. */
  const [version, setVersion] = useState(0);
  const { busy, error, run } = useSubmit(onFail);
  const edited = SLIP_KINDS.filter((item) => forms[item].subject !== info.templates[item].subject || forms[item].body !== info.templates[item].body);
  const wrong = SLIP_KINDS.find((item) => slipProblem(forms[item]));
  async function save() {
    for (const item of edited) {
      await saveSlipTemplate(item, forms[item]);
    }
  }
  return (
    <Modal wide title="Mail metni" description="Değiştirmek için yazının üstüne tıklayın. Mavi yerler her mükellefe göre kendiliğinden değişir." onClose={onClose}>
      <div className="space-y-4">
        <SelectField label="Hangi mail" value={kind} onChange={(event) => setKind(event.target.value as SlipKind)}>
          {SLIP_KINDS.map((item) => <option key={item} value={item}>{SLIP_LABELS[item]}</option>)}
        </SelectField>
        <section>
          <h3 className="mb-2 text-sm font-medium text-slate-700">Mail böyle görünecek</h3>
          <MailEditor key={`${kind}${version}`} initial={forms[kind]} values={slipValues(client, kind, month, dates)} settings={info.settings} onChange={(patch) => setForms((value) => ({ ...value, [kind]: { ...value[kind], ...patch } }))} />
          <div className="mt-1 flex justify-end">
            <button type="button" disabled={busy} onClick={() => { setForms((value) => ({ ...value, [kind]: DEFAULT_SLIPS[kind] })); setVersion((value) => value + 1); }} className="flex min-h-10 items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#21579f]">
              <FiRotateCcw className="h-3.5 w-3.5" aria-hidden />Varsayılan metne dön
            </button>
          </div>
        </section>
        {wrong ? <Alert tone="warn">{SLIP_LABELS[wrong]}: {slipProblem(forms[wrong])}</Alert> : null}
        {error ? <Alert tone="err">{error}</Alert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="neutral" disabled={busy} onClick={onClose}>Vazgeç</Button>
          <Button busy={busy} disabled={Boolean(wrong)} onClick={() => void run(save, () => onSaved(forms))}>Metni kaydet</Button>
        </div>
      </div>
    </Modal>
  );
}

type Result = { sent: string[]; failed: Record<string, string> };

/** Son kontrol; buradaki değişiklik yalnızca o maile yazılır. Birinin adresi hatalıysa diğerleri yine gider; art arda iki mail gitmezse sorun hesaptadır, durur. */
function SendForm({ groups: initial, info, today, again, onClose, onFail }: {
  groups: Group[]; info: Info; today: string; again: string[];
  onClose: (result: Result | null) => void; onFail: (cause: unknown) => void;
}) {
  const [groups] = useState(initial);
  const [shownKey, setShownKey] = useState(groups[0].key);
  const [edits, setEdits] = useState<Record<string, MailText>>({});
  /** Yalnızca bu mailde değiştirilen ödeme günleri. */
  const [changed, setChanged] = useState<Record<string, Partial<SlipDates>>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const shown = groups.find((group) => group.key === shownKey) ?? groups[0];
  const textOf = (group: Group) => edits[group.key] ?? info.templates[group.kind];
  const datesOf = (group: Group) => ({ ...group.dates, ...changed[group.key] });
  const valuesOf = (group: Group) => slipValues(group.client, group.kind, group.period, datesOf(group), group.from);
  const dates = datesOf(shown);
  const wrong = groups.find((group) => slipProblem(textOf(group)));

  async function send() {
    const result: Result = { sent: [], failed: {} };
    let streak = 0;
    for (const [index, group] of groups.entries()) {
      setProgress(index + 1);
      try {
        await sendSlips(group.client.id, group.period, slipMail(textOf(group), valuesOf(group)), group.items.map((item) => item.file), again.includes(group.key));
        result.sent.push(group.key);
        streak = 0;
      } catch (cause) {
        onFail(cause);
        result.failed[group.key] = messageOf(cause);
        streak += 1;
        if (streak === 2) {
          break;
        }
      }
    }
    onClose(result);
  }

  const busy = progress !== null;
  return (
    <Modal wide title={groups.length === 1 ? `${shown.client.name} için gönderilsin mi?` : `${groups.length} mail gönderilsin mi?`} description={SLIP_LABELS[shown.kind]} onClose={() => { if (!busy) { onClose(null); } }}>
      <div className="space-y-4">
        {groups.length > 1 ? (
          <SelectField label="Kontrol etmek istediğiniz mail" value={shown.key} onChange={(event) => setShownKey(event.target.value)}>
            {groups.map(({ key, client, kind, items }) => <option key={key} value={key}>{client.name}, {SLIP_LABELS[kind]} ({items.length} dosya)</option>)}
          </SelectField>
        ) : null}
        <dl className="grid grid-cols-[4rem_minmax(0,1fr)] gap-y-1.5 text-sm">
          <dt className="text-slate-600">Alıcı</dt><dd className="break-all font-medium">{shown.client.email}</dd>
          <dt className="pt-2 text-slate-600">Ekler</dt><dd>{shown.items.map((item) => <FileLink key={item.digest} file={item.file} />)}</dd>
        </dl>
        {SLIP_DATE_KEYS[shown.kind].length ? (
          <div className="flex flex-wrap gap-3">
            {SLIP_DATE_KEYS[shown.kind].map((item) => (
              <label key={item} className="text-sm text-slate-600">{DATE_LABELS[item]} son ödeme
                <input type="date" disabled={busy} value={dates[item]} onChange={(event) => { const { value } = event.target; if (value) { setChanged((current) => ({ ...current, [shown.key]: { ...current[shown.key], [item]: value } })); } }} className="mt-1 block h-11 rounded-lg border border-slate-300 bg-white px-3 text-[#102033]" />
              </label>
            ))}
          </div>
        ) : null}
        {[...shown.hints, ...overdue(shown.kind, dates, today)].map((hint) => <Alert key={hint} tone="warn">{hint}</Alert>)}
        <section>
          <h3 className="text-sm font-medium text-slate-700">Mail böyle görünecek</h3>
          <p className="mb-2 text-sm text-slate-600">Yazının üstüne tıklayıp yalnızca bu maili değiştirebilirsiniz.</p>
          <fieldset disabled={busy} className={busy ? "pointer-events-none opacity-60" : ""}>
            <MailEditor key={`${shown.key}${Object.values(dates).join()}`} initial={textOf(shown)} values={valuesOf(shown)} settings={info.settings} onChange={(patch) => setEdits((value) => ({ ...value, [shown.key]: { ...(value[shown.key] ?? info.templates[shown.kind]), ...patch } }))} />
          </fieldset>
        </section>
        {wrong ? <Alert tone="warn">{wrong.client.name}: {slipProblem(textOf(wrong))}</Alert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" disabled={busy} onClick={() => onClose(null)} className={buttonClass("neutral")}>Vazgeç</button>
          <Button icon={FiSend} busy={busy} disabled={Boolean(wrong)} onClick={() => void send()}>{busy ? `Gönderiliyor: ${progress}/${groups.length}` : groups.length === 1 ? "Maili gönder" : `${groups.length} maili gönder`}</Button>
        </div>
      </div>
    </Modal>
  );
}
