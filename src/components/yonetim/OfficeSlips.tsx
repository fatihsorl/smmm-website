"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiFileText, FiRotateCcw, FiSend, FiUpload, FiX } from "react-icons/fi";
import { formatDate, messageOf } from "@/lib/masraf-store";
import { Alert, Button, buttonClass, Card, EmptyState, Modal, PageHeader, SelectField, Spinner } from "@/components/panel/ui";
import MailPreview from "@/components/yonetim/MailPreview";
import PlaceEditor from "@/components/yonetim/PlaceEditor";
import { EmailCell } from "@/components/yonetim/OfficeMail";
import { loadCari, loadSlips, saveClient, saveSlipTemplate, sendSlips } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import { composeMail, isEmail, type CariSettings, type MailText } from "@/lib/office/cari";
import { addMonths, monthLabel } from "@/lib/office/rules";
import { clientsInSlip, DEFAULT_SLIP, digestOf, MAX_SLIP_BYTES, MAX_SLIPS, samplePdf, slipMail, slipProblem, type Slip, type SlipData } from "@/lib/office/slips";
import type { OfficeClient, OfficeData } from "@/lib/office/types";
import { isPdfFile } from "@/lib/upload-files";

/** note: mükellef neden kendiliğinden bulunamadı. */
type Item = { digest: string; file: File; clientId: string; note: string; found: string[] };
type Group = { client: OfficeClient; items: Item[]; sent: Slip | undefined; problem: string };

/** Tahakkuk PDF'leri yüklenir, içindeki vergi numarasından mükellef bulunur ve herkese kendi tahakkuku mail ile gider. */
export default function OfficeSlips({ data, onReload, onNotice, onFail }: {
  data: OfficeData;
  onReload: () => Promise<void>;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [info, setInfo] = useState<(SlipData & { settings: CariSettings }) | null>(null);
  const [error, setError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [reading, setReading] = useState(false);
  const [month, setMonth] = useState(() => addMonths(data.today.slice(0, 7), -1));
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

  async function add(files: File[]) {
    setReading(true);
    setError("");
    const skipped: string[] = [];
    const next: Item[] = [];
    const { pdfText } = await import("@/lib/pdf-pages");
    for (const file of files) {
      if (!isPdfFile(file) || file.size > MAX_SLIP_BYTES) {
        skipped.push(file.name);
        continue;
      }
      const digest = await digestOf(file);
      if ([...items, ...next].some((item) => item.digest === digest)) {
        continue;
      }
      const text = await pdfText(file).catch(() => null);
      const found = text ? clientsInSlip(text, data.clients) : [];
      next.push({
        digest, file, found: found.map((client) => client.id), clientId: found.length === 1 ? found[0].id : "",
        note: found.length > 1 ? `Dosyada birden çok mükellefin numarası var: ${found.map((client) => client.name).join(", ")}`
          : text === null ? "Dosya okunamadı" : text.trim() ? "Dosyadaki vergi numarası listenizde yok" : "Dosya taranmış resim, içindeki yazı okunamıyor",
      });
    }
    setItems((value) => [...value, ...next]);
    setReading(false);
    if (skipped.length) {
      setError(`Eklenmedi: ${skipped.join(", ")}. Yalnızca 4 MB'tan küçük PDF yüklenir.`);
    }
  }

  function addSamples() {
    const samples = data.clients.slice(0, 4);
    void add([
      ...samples.flatMap((client) => ["KDV", "Muhtasar"].slice(0, client.type === "ŞAHIS" ? 1 : 2).map((kind) =>
        samplePdf(`${client.name} ${kind} tahakkuk.pdf`, ["ORNEK TAHAKKUK FISI", kind, `Vergi No: ${client.taxNo}`]))),
      samplePdf("Bilinmeyen tahakkuk.pdf", ["ORNEK TAHAKKUK FISI", "Vergi No: 9999999999"]),
    ]);
  }

  const assign = (digest: string, clientId: string) => setItems((value) => value.map((item) => (item.digest === digest ? { ...item, clientId } : item)));
  const remove = (digest: string) => setItems((value) => value.filter((item) => item.digest !== digest));
  const unknown = items.filter((item) => !item.clientId);
  const groups = data.clients.flatMap((client): Group[] => {
    const own = items.filter((item) => item.clientId === client.id);
    if (!own.length) {
      return [];
    }
    const before = info.slips.filter((slip) => slip.clientId === client.id && slip.status !== "hata" && own.some((item) => item.digest === slip.digest));
    return [{
      client, items: own, sent: before[0],
      problem: !isEmail(client.email) ? "E-posta adresini yazın"
        : own.length > MAX_SLIPS || own.reduce((sum, item) => sum + item.file.size, 0) > MAX_SLIP_BYTES ? `Bir mailde en çok ${MAX_SLIPS} dosya ve 4 MB gider` : "",
    }];
  });
  const ready = groups.filter((group) => !group.problem && (!group.sent || again.includes(group.client.id)));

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
      <PageHeader title="Tahakkuk gönder" description="Tahakkuk PDF’lerini yükleyin. Panel vergi numarasından mükellefi bulur, herkese yalnızca kendi tahakkuku gider." />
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
          <span className="text-sm text-slate-600">Hepsini birden seçebilir ya da buraya sürükleyebilirsiniz.</span>
          <input
            type="file" accept="application/pdf,.pdf" multiple disabled={reading} className="sr-only"
            onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ""; void add(files); }}
          />
        </label>
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
          <SelectField label="Dönem" value={month} onChange={(event) => setMonth(event.target.value)}>
            {months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}
          </SelectField>
          <Button variant="outline" onClick={() => setDialog("text")}>Mail metnini düzenle</Button>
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
            <Button icon={FiSend} disabled={!ready.length || !info.mailReady || reading} onClick={() => setDialog("send")}>{ready.length ? `${ready.length} mükellefe gönder` : "Gönder"}</Button>
          </div>
          <ul className="divide-y divide-slate-200">
            {groups.map(({ client, items: own, sent, problem }) => (
              <li key={client.id} className="grid gap-x-5 gap-y-2 p-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_17rem_12rem] lg:items-start">
                <div className="min-w-0">
                  <p className="font-semibold">{client.name}</p>
                  <ul>{own.map((item) => (
                    <li key={item.digest} className="flex items-center gap-1">
                      <FileLink file={item.file} />
                      {item.found.length === 1 && item.found[0] === client.id ? null : <span className="shrink-0 text-xs text-amber-800">elle seçildi</span>}
                      <RemoveButton name={item.file.name} onClick={() => remove(item.digest)} />
                    </li>
                  ))}</ul>
                </div>
                <div className="overflow-hidden rounded-lg border border-slate-300"><EmailCell key={client.email} value={client.email} label={`${client.name} e-posta adresi`} onSave={(email) => void saveEmail(client, email)} /></div>
                <div className="text-sm lg:pt-2.5">
                  {failed[client.id] ? <p className="text-red-700">{failed[client.id]}</p>
                    : sent ? (
                      <>
                        {sent.status === "gonderildi"
                          ? <p className="font-medium text-emerald-700">{formatDate(sent.at.slice(0, 10))} günü gönderildi</p>
                          : <p className="text-amber-900">Yarım kaldı, mail gitmiş de olabilir</p>}
                        <label className="mt-1 flex items-center gap-2 text-slate-700">
                          <input type="checkbox" checked={again.includes(client.id)} onChange={(event) => setAgain((value) => (event.target.checked ? [...value, client.id] : value.filter((id) => id !== client.id)))} className="h-4 w-4 accent-[#21579f]" />
                          Tekrar gönder
                        </label>
                      </>
                    ) : problem ? <p className="text-amber-900">{problem}</p> : <p className="text-slate-600">Hazır</p>}
                </div>
              </li>
            ))}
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
            <TextForm key="text" info={info} client={groups[0]?.client ?? data.clients[0]} month={month} onClose={() => setDialog(null)} onFail={onFail} onSaved={(template) => { setInfo({ ...info, template }); setDialog(null); onNotice("Mail metni kaydedildi"); }} />
          ) : dialog === "send" ? (
            <SendForm
              key="send" groups={ready} info={info} month={month} again={again} onFail={onFail}
              onClose={(result) => {
                setDialog(null);
                if (result) {
                  setFailed(result.failed);
                  setAgain((value) => value.filter((id) => !result.sent.includes(id)));
                  onNotice(`${result.sent.length} mükellefe gönderildi`);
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

/** Metin, mailin görüneceği yerin üstünde değiştirilir; ayrı bir yazma kutusu ve {…} yoktur. */
function TextForm({ info, client, month, onSaved, onClose, onFail }: {
  info: SlipData & { settings: CariSettings }; client: OfficeClient | undefined; month: string;
  onSaved: (template: MailText) => void; onClose: () => void; onFail: (cause: unknown) => void;
}) {
  const [form, setForm] = useState<MailText>(info.template);
  /** Varsayılana dönünce kutular yeniden çizilsin. */
  const [version, setVersion] = useState(0);
  const { busy, error, run } = useSubmit(onFail);
  const problem = slipProblem(form);
  const values = { unvan: client?.fullName || client?.name || "Mükellefin unvanı", "dönem": monthLabel(month) };
  return (
    <Modal wide title="Mail metni" description="Değiştirmek için yazının üstüne tıklayın. Mavi yerler her mükellefe göre kendiliğinden değişir." onClose={onClose}>
      <div className="space-y-4">
        <section>
          <h3 className="mb-2 text-sm font-medium text-slate-700">Mail böyle görünecek</h3>
          <div className="overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#21579f]">
            <div className="flex gap-2 border-b border-slate-200 px-4 py-3 text-[15px]">
              <span className="shrink-0 text-slate-600">Konu:</span>
              <PlaceEditor key={version} label="Konu" initial={form.subject} values={values} onChange={(subject) => setForm((value) => ({ ...value, subject }))} className="min-w-0 flex-1 font-semibold" />
            </div>
            <div className="p-4 font-[Arial,Helvetica,sans-serif] text-[15px] leading-[1.6] text-slate-800">
              <PlaceEditor key={version} multiline label="Mail metni" initial={form.body} values={values} onChange={(body) => setForm((value) => ({ ...value, body }))} className="mb-5 min-h-24" />
              {/* Metin boş verilince yalnızca kapanış ve imza çizilir. */}
              <div dangerouslySetInnerHTML={{ __html: composeMail({ subject: "", body: "" }, info.settings, false).html }} />
            </div>
          </div>
          <div className="mt-1 flex justify-end">
            <button type="button" disabled={busy} onClick={() => { setForm(DEFAULT_SLIP); setVersion((value) => value + 1); }} className="flex min-h-10 items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#21579f]">
              <FiRotateCcw className="h-3.5 w-3.5" aria-hidden />Varsayılan metne dön
            </button>
          </div>
        </section>
        {problem ? <Alert tone="warn">{problem}</Alert> : null}
        {error ? <Alert tone="err">{error}</Alert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="neutral" disabled={busy} onClick={onClose}>Vazgeç</Button>
          <Button busy={busy} disabled={Boolean(problem)} onClick={() => void run(() => saveSlipTemplate(form), () => onSaved(form))}>Metni kaydet</Button>
        </div>
      </div>
    </Modal>
  );
}

type Result = { sent: string[]; failed: Record<string, string> };

/** Son kontrol. Birinin adresi hatalıysa diğerleri yine gider; art arda iki mail gitmezse sorun hesaptadır, durur. */
function SendForm({ groups: initial, info, month, again, onClose, onFail }: {
  groups: Group[]; info: SlipData & { settings: CariSettings }; month: string; again: string[];
  onClose: (result: Result | null) => void; onFail: (cause: unknown) => void;
}) {
  const [groups] = useState(initial);
  const [shownId, setShownId] = useState(groups[0].client.id);
  const [progress, setProgress] = useState<number | null>(null);
  const shown = groups.find((group) => group.client.id === shownId) ?? groups[0];

  async function send() {
    const result: Result = { sent: [], failed: {} };
    let streak = 0;
    for (const [index, { client, items }] of groups.entries()) {
      setProgress(index + 1);
      try {
        await sendSlips(client.id, month, slipMail(client, month, info.template), items.map((item) => item.file), again.includes(client.id));
        result.sent.push(client.id);
        streak = 0;
      } catch (cause) {
        onFail(cause);
        result.failed[client.id] = messageOf(cause);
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
    <Modal wide title={groups.length === 1 ? `${shown.client.name} için gönderilsin mi?` : `${groups.length} mükellefe gönderilsin mi?`} description={`Dönem: ${monthLabel(month)}`} onClose={() => { if (!busy) { onClose(null); } }}>
      <div className="space-y-4">
        {groups.length > 1 ? (
          <SelectField label="Kontrol etmek istediğiniz mail" value={shown.client.id} onChange={(event) => setShownId(event.target.value)}>
            {groups.map(({ client, items }) => <option key={client.id} value={client.id}>{client.name} ({items.length} dosya)</option>)}
          </SelectField>
        ) : null}
        <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-y-1.5 text-sm">
          <dt className="text-slate-600">Alıcı</dt><dd className="break-all font-medium">{shown.client.email}</dd>
          <dt className="text-slate-600">Konu</dt><dd className="font-medium">{slipMail(shown.client, month, info.template).subject}</dd>
          <dt className="text-slate-600">Ekler</dt><dd>{shown.items.map((item) => <FileLink key={item.digest} file={item.file} />)}</dd>
        </dl>
        <MailPreview mail={slipMail(shown.client, month, info.template)} settings={info.settings} payment={false} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" disabled={busy} onClick={() => onClose(null)} className={buttonClass("neutral")}>Vazgeç</button>
          <Button icon={FiSend} busy={busy} onClick={() => void send()}>{busy ? `Gönderiliyor: ${progress}/${groups.length}` : groups.length === 1 ? "Maili gönder" : `${groups.length} maili gönder`}</Button>
        </div>
      </div>
    </Modal>
  );
}
