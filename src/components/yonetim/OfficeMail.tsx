"use client";

import { AnimatePresence } from "framer-motion";
import { useState } from "react";
import { createPortal } from "react-dom";
import { FiMail } from "react-icons/fi";
import { formatAmount, formatDate, messageOf } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, Card, EmptyState, Modal, PageHeader, Spinner, SwitchField, TextAreaField } from "@/components/panel/ui";
import { saveCariSettings, saveClient, saveRemind, sendReminder } from "@/components/yonetim/store";
import { useCari, useSubmit, type FormProps, type Row } from "@/components/yonetim/use-cari";
import { isDue, isEmail, reminderMail, type CariSettings } from "@/lib/office/cari";
import type { OfficeData } from "@/lib/office/types";

/** Hatırlatma maillerinin tamamı burada: kime gideceği, adresler, otomatik gönderim ve ödeme bilgisi. */
export default function OfficeMail({ data, onReload, onNotice, onFail }: {
  data: OfficeData;
  onReload: () => Promise<void>;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const { cari, setCari, error, setError, load, rows } = useCari(data, onFail);
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState<Row[] | null>(null);

  if (!cari) {
    return error ? (
      <Card><EmptyState icon={FiMail} title="Hatırlatmalar açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : (
      <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>
    );
  }

  const lastOf = (row: Row) => cari.reminders.find((item) => item.clientId === row.client.id);
  const sentToday = (row: Row) => { const last = lastOf(row); return last?.day === data.today && last.status !== "hata"; };
  const ready = (row: Row) => row.statement.lateAmount > 0 && isEmail(row.client.email) && !sentToday(row);
  const late = rows.filter((row) => row.statement.lateAmount > 0).sort((a, b) => b.statement.lateAmount - a.statement.lateAmount);
  const list = all ? rows : late;
  const usable = list.filter(ready);
  const chosen = usable.filter((row) => picked.includes(row.client.id));
  const due = rows.filter((row) => isDue(row.client, row.account, row.statement, cari.reminders, data.today));

  async function change(row: Row, action: () => Promise<unknown>, message: string) {
    try {
      await action();
      setError("");
      onNotice(`${row.client.name}: ${message}`);
    } catch (cause) {
      onFail(cause);
      await load();
      setError(`${row.client.name}: kaydedilemedi. ${messageOf(cause)}`);
    }
  }
  function toggleAuto(row: Row, remind: boolean) {
    setCari((value) => value && ({ ...value, accounts: value.accounts.map((item) => (item.clientId === row.client.id ? { ...item, remind } : item)) }));
    void change(row, () => saveRemind(row.client.id, remind), remind ? "otomatik maile eklendi" : "otomatik mailden çıkarıldı");
  }

  const TH = "border-b border-slate-300 bg-slate-100 px-2 py-2 font-medium";
  const TD = "border-b border-slate-200 px-2";
  return (
    <>
      <PageHeader title="Hatırlatma mailleri" description="Geciken borcu olan mükellefe buradan mail gönderin." />
      {cari.mailReady ? null : (
        <div className="mb-4"><Alert tone="warn">Sitenin e-posta hesabı henüz tanımlı değil. Tanımlanana kadar hiçbir mail gitmez.</Alert></div>
      )}
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0 rounded-lg border border-slate-300 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 p-2">
            <div className="flex rounded-lg border border-slate-300 p-0.5" role="group" aria-label="Liste">
              {([[false, `Geciken borcu olan (${late.length})`], [true, `Hepsi (${rows.length})`]] as const).map(([value, text]) => (
                <button key={text} type="button" aria-pressed={all === value} onClick={() => setAll(value)} className={`min-h-9 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#21579f] ${all === value ? "bg-[#21579f] text-white" : "text-slate-600 hover:text-[#21579f]"}`}>{text}</button>
              ))}
            </div>
            <Button icon={FiMail} disabled={!chosen.length || !cari.mailReady} onClick={() => setSending(chosen)}>
              {chosen.length ? `Seçilen ${chosen.length} kişiye gönder` : "Seçilenlere gönder"}
            </Button>
          </div>
          {list.length ? (
            <TableScroll className="overflow-x-auto rounded-b-[7px]">
              <table className="w-full min-w-[760px] table-fixed border-separate border-spacing-0 text-left text-[13px]">
                <thead>
                  <tr>
                    <th scope="col" className={`${TH} w-10 text-center`}>
                      <input type="checkbox" aria-label="Gönderilebilecek herkesi seç" disabled={!usable.length} checked={usable.length > 0 && chosen.length === usable.length} onChange={(event) => setPicked(event.target.checked ? usable.map((row) => row.client.id) : [])} className="h-4 w-4 align-middle accent-[#21579f]" />
                    </th>
                    <th scope="col" className={TH}>Mükellef</th>
                    <th scope="col" className={`${TH} w-24 text-right`}>Geciken</th>
                    <th scope="col" className={`${TH} w-[27%]`}>E-posta adresi</th>
                    <th scope="col" className={`${TH} w-24`}>Son mail</th>
                    <th scope="col" className={`${TH} w-[70px] text-center`}>Otomatik</th>
                    <th scope="col" className={`${TH} w-20`}><span className="sr-only">Mail</span></th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((row) => {
                    const { client, account, statement } = row;
                    const last = lastOf(row);
                    return (
                      <tr key={client.id}>
                        <td className={`${TD} text-center`}>
                          <input type="checkbox" aria-label={`${client.name} seç`} disabled={!ready(row)} checked={chosen.includes(row)} onChange={(event) => setPicked(event.target.checked ? [...picked, client.id] : picked.filter((id) => id !== client.id))} className="h-4 w-4 align-middle accent-[#21579f]" />
                        </td>
                        <th scope="row" className={`${TD} py-1.5 font-medium`}>
                          {client.name}
                          {statement.unpaid.length ? <span className="block text-xs font-normal text-slate-500">{statement.unpaid.slice(0, 2).join(", ")}{statement.unpaid.length > 2 ? ` ve ${statement.unpaid.length - 2} kalem daha` : ""}</span> : null}
                        </th>
                        <td className={`${TD} text-right font-semibold tabular-nums ${statement.lateAmount ? "text-red-700" : "font-normal text-slate-500"}`}>{statement.lateAmount ? formatAmount(statement.lateAmount).replace(/,00 TL$/, " TL") : "Yok"}</td>
                        <td className="border-b border-slate-200 p-0">
                          <EmailCell key={client.email} value={client.email} label={`${client.name} e-posta adresi`} onSave={(email) => void change(row, async () => { await saveClient({ ...client, email }); await onReload(); }, "e-posta adresi kaydedildi")} />
                        </td>
                        <td className={`${TD} text-xs ${last?.status === "hata" ? "text-red-700" : "text-slate-600"}`}>{last ? `${formatDate(last.day)}${last.status === "hata" ? ", gitmedi" : ""}` : "Hiç gitmedi"}</td>
                        <td className={`${TD} text-center`}>
                          <input type="checkbox" aria-label={`${client.name}: otomatik mail gitsin`} checked={account.remind} onChange={(event) => toggleAuto(row, event.target.checked)} className="h-4 w-4 align-middle accent-[#21579f]" />
                        </td>
                        <td className="border-b border-slate-200 p-0">
                          {statement.lateAmount ? <button type="button" aria-label={`${client.name}: maili gör`} onClick={() => setSending([row])} className="h-11 w-full text-center font-medium text-[#21579f] hover:bg-[#21579f]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">Maili gör</button> : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          ) : (
            <EmptyState icon={FiMail} title="Geciken borç yok" description="E-posta adreslerini yazmak için Hepsi listesini açın." />
          )}
        </section>
        <Settings key={JSON.stringify(cari.settings)} settings={cari.settings} due={due} onFail={onFail} onDone={() => { onNotice("Mail ayarları kaydedildi"); void load(); }} />
      </div>
      {createPortal(
        <AnimatePresence>
          {sending ? (
            <SendForm
              key="send"
              rows={sending}
              settings={cari.settings}
              blocked={!cari.mailReady ? "Sitenin e-posta hesabı tanımlı değil." : sending.length === 1 && sentToday(sending[0]) ? "Bugün bu mükellefe zaten mail gönderildi." : ""}
              onClose={() => { setSending(null); void load(); }}
              onFail={onFail}
              onDone={() => { onNotice(sending.length === 1 ? `${sending[0].client.name}: mail gönderildi` : `${sending.length} mail gönderildi`); setSending(null); setPicked([]); void load(); }}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/** Adres listede yazılır, kutudan çıkınca mükellefin kartına kaydedilir. */
function EmailCell({ value, label, onSave }: { value: string; label: string; onSave: (email: string) => void }) {
  const [text, setText] = useState(value);
  const [invalid, setInvalid] = useState(false);
  function commit() {
    const email = text.trim();
    const wrong = Boolean(email) && !isEmail(email);
    setInvalid(wrong && email !== value);
    if (!wrong && email !== value) {
      onSave(email);
    }
  }
  return (
    <input
      type="email"
      aria-label={label}
      aria-invalid={invalid}
      title={invalid ? "Adresi tam yazın, örneğin ad@firma.com" : undefined}
      placeholder="Adres yazın"
      maxLength={120}
      value={text}
      onChange={(event) => { setInvalid(false); setText(event.target.value); }}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      className={`block h-11 w-full px-2 outline-none transition-colors placeholder:text-slate-500 focus:ring-2 focus:ring-inset focus:ring-[#21579f] ${invalid ? "bg-red-100 ring-2 ring-inset ring-red-600" : value ? "bg-transparent hover:bg-[#21579f]/5" : "bg-amber-50"}`}
    />
  );
}

function Settings({ settings, due, onDone, onFail }: Pick<FormProps, "onFail"> & { settings: CariSettings; due: Row[]; onDone: () => void }) {
  const [auto, setAuto] = useState(settings.auto);
  const [paymentInfo, setPaymentInfo] = useState(settings.paymentInfo);
  const { busy, error, run } = useSubmit(onFail);
  const changed = auto !== settings.auto || paymentInfo.trim() !== settings.paymentInfo;
  return (
    <form className="space-y-4 rounded-lg border border-slate-300 bg-white p-4" onSubmit={(event) => { event.preventDefault(); void run(() => saveCariSettings({ auto, paymentInfo: paymentInfo.trim() }), onDone); }}>
      <SwitchField label="Otomatik mail" hint="Açıksa, 2 ay ve üzeri gecikene hafta içi sabah gider. Aynı kişiye en çok 30 günde bir." checked={auto} onChange={setAuto} />
      {auto && !settings.auto ? (
        <Alert tone="warn">
          {due.length ? `Kaydedince ilk gönderimde mail gidecekler: ${due.map((row) => row.client.name).join(", ")}` : "Şu an otomatik mail gidecek mükellef yok."}
        </Alert>
      ) : null}
      <TextAreaField label="Ödeme bilgisi" optional maxLength={500} placeholder="Banka, hesap sahibi ve IBAN" hint="Yazarsanız her mailin altına eklenir." value={paymentInfo} onChange={(event) => setPaymentInfo(event.target.value)} />
      {error ? <Alert tone="err">{error}</Alert> : null}
      <Button type="submit" busy={busy} disabled={!changed} className="w-full">Ayarları kaydet</Button>
    </form>
  );
}

/** Göndermeden önce mailin kendisi görünür. Biri gitmezse durur, tekrar basınca kalanlardan devam eder. */
function SendForm({ rows, settings, blocked, onDone, onClose, onFail }: FormProps & { rows: Row[]; settings: CariSettings; blocked: string; onDone: () => void }) {
  const [sent, setSent] = useState<string[]>([]);
  const { busy, error, run } = useSubmit(onFail);
  const left = rows.filter((row) => !sent.includes(row.client.id));
  const sample = left[0] ?? rows[0];
  const mail = reminderMail(sample.client, sample.statement, settings.paymentInfo);
  const missing = rows.filter((row) => !isEmail(row.client.email));

  async function send() {
    for (const row of left) {
      try {
        await sendReminder(row.client.id);
      } catch (cause) {
        throw rows.length === 1 ? cause : new Error(`${row.client.name}: ${messageOf(cause)}`, { cause });
      }
      setSent((value) => [...value, row.client.id]);
    }
  }

  return (
    <Modal
      wide
      title={rows.length === 1 ? "Hatırlatma maili" : `${rows.length} kişiye mail gönderilsin mi?`}
      description={missing.length ? "Göndermek için önce e-posta adresini yazın." : rows.length === 1 ? `Alıcı: ${sample.client.email}` : rows.map((row) => row.client.name).join(", ")}
      onClose={onClose}
    >
      {rows.length > 1 ? <p className="mb-2 text-sm text-slate-600">Örnek olarak {sample.client.name} için gidecek mail:</p> : null}
      <div className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed">
        <p className="font-semibold">{mail.subject}</p>
        <p className="mt-3 whitespace-pre-line break-words">{mail.text}</p>
      </div>
      {blocked ? <div className="mt-4"><Alert tone="warn">{blocked}</Alert></div> : null}
      {error ? <div className="mt-4"><Alert tone="err">{sent.length ? `${sent.length} mail gönderildi, ${left.length} kaldı. ` : ""}{error}</Alert></div> : null}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="neutral" disabled={busy} onClick={onClose}>{sent.length ? "Kapat" : "Vazgeç"}</Button>
        <Button icon={FiMail} busy={busy} disabled={Boolean(blocked) || missing.length > 0} onClick={() => void run(send, onDone)}>{rows.length === 1 ? "Maili gönder" : `${left.length} maili gönder`}</Button>
      </div>
    </Modal>
  );
}
