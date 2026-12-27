"use client";

import { useState } from "react";
import { FiChevronDown, FiRotateCcw, FiSend } from "react-icons/fi";
import { Alert, Button, Modal, SwitchField, TextAreaField } from "@/components/panel/ui";
import MailEditor from "@/components/yonetim/MailEditor";
import { saveCariSettings, sendTestMail } from "@/components/yonetim/store";
import { useSubmit, type FormProps, type Row } from "@/components/yonetim/use-cari";
import { bodyHtml, DEFAULT_MAIL, reminderValues, SAMPLE, settingsProblem, type CariData, type CariSettings } from "@/lib/office/cari";

const VALUES = reminderValues(SAMPLE.client, SAMPLE.statement);
const TABLES = { "borçlar": bodyHtml(VALUES["borçlar"]) };

/** Hatırlatma maillerinin ayarları: otomatik gönderim, metin, ödeme bilgisi ve imza. due: otomatik mail açılırsa ilk gönderimde mail gidecekler. */
export default function MailSettings({ cari, due, onClose, onSaved, onFail }: FormProps & { cari: CariData; due: Row[]; onSaved: () => void }) {
  const { settings } = cari;
  const [form, setForm] = useState<CariSettings>(settings);
  /** Varsayılana dönünce mail yeniden çizilsin. */
  const [version, setVersion] = useState(0);
  const [tested, setTested] = useState(false);
  const saving = useSubmit(onFail);
  const testing = useSubmit(onFail);
  const set = (patch: Partial<CariSettings>) => { setTested(false); setForm((value) => ({ ...value, ...patch })); };
  const problem = settingsProblem(form);

  return (
    <Modal wide title="Mail ayarları" description="Burada yaptığınız değişiklik bütün hatırlatma maillerinde geçerli olur." onClose={onClose}>
      <div className="space-y-6">
        <div>
          <SwitchField label="Otomatik mail" hint="Açıksa 2 ay ve üzeri gecikene hafta içi sabah kendiliğinden gider. Aynı kişiye 30 günde en çok bir kez." checked={form.auto} onChange={(auto) => set({ auto })} />
          {form.auto && !settings.auto ? (
            <Alert tone="warn">
              {due.length ? `Kaydedince ilk gönderimde mail gidecekler: ${due.map((row) => row.client.name).join(", ")}` : "Şu an otomatik mail gidecek mükellef yok."}
            </Alert>
          ) : null}
        </div>

        <section>
          <h3 className="text-sm font-medium text-slate-700">Mail böyle görünecek</h3>
          <p className="mb-2 text-sm text-slate-600">Değiştirmek için yazının üstüne tıklayın. Mavi yerler her mükellefe göre kendiliğinden dolar.</p>
          <MailEditor key={version} initial={form} values={VALUES} tables={TABLES} settings={form} payment={form.payment} onChange={set} />
          <div className="mt-1 flex justify-end">
            <button type="button" disabled={saving.busy} onClick={() => { set({ subject: DEFAULT_MAIL.subject, body: DEFAULT_MAIL.body }); setVersion((value) => value + 1); }} className="flex min-h-10 items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#21579f]">
              <FiRotateCcw className="h-3.5 w-3.5" aria-hidden />Varsayılan metne dön
            </button>
          </div>
        </section>

        <div className="divide-y divide-slate-200 rounded-xl border border-slate-300">
          <Fold title="Ödeme bilgisi" note={form.paymentInfo.trim() ? (form.payment ? "Maillere ekleniyor" : "Eklenmiyor") : "Yazılmadı"}>
            <TextAreaField label="Banka, hesap sahibi ve IBAN" maxLength={500} value={form.paymentInfo} onChange={(event) => set({ paymentInfo: event.target.value })} />
            {form.paymentInfo.trim() ? <SwitchField label="Maillere eklensin" checked={form.payment} onChange={(payment) => set({ payment })} /> : null}
          </Fold>
          <Fold title="İmza" note={form.signature.trim().split("\n")[0] || "Yazılmadı"}>
            <TextAreaField label="Mailin altındaki imza" hint="İlk satır büyük ve kalın yazılır. Tahakkuk maillerinde de bu imza kullanılır." rows={7} maxLength={800} value={form.signature} onChange={(event) => set({ signature: event.target.value })} />
          </Fold>
        </div>

        {problem ? <Alert tone="warn">{problem}</Alert> : null}
        {saving.error || testing.error ? <Alert tone="err">{saving.error || testing.error}</Alert> : null}
        {tested ? <Alert tone="ok">Deneme maili kendi adresinize gönderildi.</Alert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" icon={FiSend} busy={testing.busy} disabled={!cari.mailReady || Boolean(problem) || saving.busy} onClick={() => void testing.run(() => sendTestMail(form), () => setTested(true))} className="sm:mr-auto">Kendime deneme gönder</Button>
          <Button variant="neutral" disabled={saving.busy} onClick={onClose}>Vazgeç</Button>
          <Button busy={saving.busy} disabled={Boolean(problem)} onClick={() => void saving.run(() => saveCariSettings(form), onSaved)}>Kaydet</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Seyrek değişen ayar kapalı durur; dokununca açılır. */
function Fold({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 font-medium">{title}</span>
        <span className="min-w-0 flex-1 truncate text-right text-slate-600">{note}</span>
        <FiChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-2 px-4 pb-4 pt-1">{children}</div>
    </details>
  );
}
