"use client";

import { useState } from "react";
import { FiSend } from "react-icons/fi";
import { Alert, Button, Card, Spinner, SwitchField, TextAreaField, TextField } from "@/components/panel/ui";
import MailFoot from "@/components/yonetim/MailFoot";
import { saveCariSettings, sendTestMail } from "@/components/yonetim/store";
import { useCari, useSubmit, type Row } from "@/components/yonetim/use-cari";
import { DEFAULT_MAIL, isDue, settingsProblem, type CariData, type CariSettings } from "@/lib/office/cari";
import type { OfficeData } from "@/lib/office/types";

type Props = { data: OfficeData; onNotice: (message: string) => void; onFail: (cause: unknown) => void };

/** Hatırlatma maillerinin bütün ayarları: metin, imza, ödeme bilgisi ve otomatik gönderim. */
export default function MailSettings({ data, onNotice, onFail }: Props) {
  const { cari, error, load, rows } = useCari(data, onFail);
  if (!cari) {
    return (
      <Card className="p-5">
        <h2 className="text-lg font-semibold">Hatırlatma mailleri</h2>
        {error ? (
          <div className="mt-4 space-y-3"><Alert tone="err">{error}</Alert><Button onClick={() => void load()}>Tekrar dene</Button></div>
        ) : <div className="flex justify-center py-16 text-[#21579f]"><Spinner className="h-8 w-8" /></div>}
      </Card>
    );
  }
  const due = rows.filter((row) => isDue(row.client, row.account, row.statement, cari.reminders, data.today));
  return <MailForm key={JSON.stringify(cari.settings)} cari={cari} due={due} onFail={onFail} onNotice={onNotice} onSaved={load} />;
}

function MailForm({ cari, due, onSaved, onNotice, onFail }: Omit<Props, "data"> & { cari: CariData; due: Row[]; onSaved: () => Promise<void> }) {
  const { settings } = cari;
  const [form, setForm] = useState<CariSettings>(settings);
  const saving = useSubmit(onFail);
  const testing = useSubmit(onFail);
  const set = (patch: Partial<CariSettings>) => setForm((value) => ({ ...value, ...patch }));
  const text = (key: "subject" | "body" | "signature" | "paymentInfo") => ({
    value: form[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [key]: event.target.value }),
  });
  const changed = JSON.stringify(form) !== JSON.stringify(settings);
  const problem = settingsProblem(form);
  const original = form.subject === DEFAULT_MAIL.subject && form.body === DEFAULT_MAIL.body;

  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Hatırlatma mailleri</h2>
      {cari.sender ? <p className="mt-1 break-words text-sm text-slate-600">Gönderen: {cari.sender}</p> : null}
      <form
        className="mt-4 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!problem) {
            void saving.run(() => saveCariSettings(form), () => { onNotice("Mail ayarları kaydedildi"); void onSaved(); });
          }
        }}
      >
        <div>
          <SwitchField label="Otomatik mail" hint="Açıksa, 2 ay ve üzeri gecikene hafta içi sabah gider. Aynı kişiye en çok 30 günde bir." checked={form.auto} onChange={(auto) => set({ auto })} />
          {form.auto && !settings.auto ? (
            <Alert tone="warn">
              {due.length ? `Kaydedince ilk gönderimde mail gidecekler: ${due.map((row) => row.client.name).join(", ")}` : "Şu an otomatik mail gidecek mükellef yok."}
            </Alert>
          ) : null}
        </div>
        <TextField label="Konu" placeholder="Mailin konusu" required maxLength={150} {...text("subject")} />
        <div>
          <TextAreaField label="Mail metni" required rows={12} maxLength={4000} hint="{unvan}, {borçlar} ve {tutar} yazan yerlere her mükellefin kendi bilgisi gelir." {...text("body")} />
          {original ? null : (
            <button type="button" onClick={() => set({ subject: DEFAULT_MAIL.subject, body: DEFAULT_MAIL.body })} className="mt-1 min-h-10 text-sm font-medium text-[#21579f] hover:underline">
              Hazır metne dön
            </button>
          )}
        </div>
        <div>
          <TextAreaField label="Ödeme bilgisi" optional maxLength={500} placeholder="Banka, hesap sahibi ve IBAN" {...text("paymentInfo")} />
          <SwitchField label="Ödeme bilgisi maillere eklensin" hint="Elle gönderirken her mailde ayrıca seçebilirsiniz." checked={form.payment} onChange={(payment) => set({ payment })} />
        </div>
        <TextAreaField label="İmza" hint="İlk satır büyük ve kalın yazılır." optional rows={8} maxLength={800} placeholder="Ad, unvan ve iletişim bilgileri" {...text("signature")} />
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Mailin altı böyle görünür</p>
          <div className="rounded-xl bg-slate-50 p-4"><MailFoot settings={form} payment={form.payment} /></div>
        </div>
        {problem ? <Alert tone="warn">{problem}</Alert> : null}
        {saving.error || testing.error ? <Alert tone="err">{saving.error || testing.error}</Alert> : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" busy={saving.busy} disabled={!changed || Boolean(problem)} className="sm:flex-1">Mail ayarlarını kaydet</Button>
          <Button variant="outline" icon={FiSend} busy={testing.busy} disabled={!cari.mailReady || Boolean(problem)} onClick={() => void testing.run(() => sendTestMail(form), () => onNotice("Deneme maili kendi adresinize gönderildi"))}>
            Kendime deneme gönder
          </Button>
        </div>
      </form>
    </Card>
  );
}
