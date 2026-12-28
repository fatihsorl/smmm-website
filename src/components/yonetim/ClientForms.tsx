"use client";

import { useEffect, useState } from "react";
import { FiFileText, FiUpload } from "react-icons/fi";
import { messageOf, parseAmount } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, Modal, SelectField, Spinner, SwitchField, TextAreaField, TextField } from "@/components/panel/ui";
import { loadSecrets, saveClient, saveSecrets, sendWorkbook, TYPE_LABELS } from "@/components/yonetim/store";
import { addMonths, CLIENT_TYPES, monthLabel, type ClientType, type Duties } from "@/lib/office/rules";
import {
  BOOK_LABELS, defaultBook, INVOICE_LABELS, type BookType, type ImportPreview, type InvoiceType, type OfficeClient, type Secrets,
} from "@/lib/office/types";
import { isValidTaxId } from "@/lib/tax-id";

/** Kaydetme düğmesi, hata iletisi ve bekleme durumu her formda aynı. */
function useSubmit(onFail: (cause: unknown) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
      onFail(cause);
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

const sameDuties = (a: Duties, b: Duties) =>
  (["kdv", "kdv2", "muhtasar", "sgk", "gecici", "defter"] as const).every((key) => a[key] === b[key]) && Boolean(a.defterAylik) === Boolean(b.defterAylik);

export function ClientForm({ client, today, onClose, onSaved, onFail }: {
  client: OfficeClient | null;
  today: string;
  onClose: () => void;
  onSaved: (client: OfficeClient) => void;
  onFail: (cause: unknown) => void;
}) {
  const current = today.slice(0, 7);
  const last = client?.duties[client.duties.length - 1];
  const [form, setForm] = useState({
    name: client?.name ?? "",
    fullName: client?.fullName ?? "",
    type: client?.type ?? ("LTD" as ClientType),
    bookType: client ? client.bookType : defaultBook("LTD"),
    invoiceType: client?.invoiceType ?? ("" as InvoiceType),
    taxNo: client?.taxNo ?? "",
    tckn: client?.tckn ?? "",
    tradeNo: client?.tradeNo ?? "",
    mersis: client?.mersis ?? "",
    workplaces: client?.workplaces ?? "",
    capital: client?.capital ?? "",
    address: client?.address ?? "",
    phone: client?.phone ?? "",
    email: client?.email ?? "",
    fee: client?.fee ? (client.fee / 100).toFixed(2).replace(".", ",") : "",
    ledgerFee: client?.ledgerFee ? (client.ledgerFee / 100).toFixed(2).replace(".", ",") : "",
    note: client?.note ?? "",
    ended: Boolean(client?.endMonth),
  });
  const [duties, setDuties] = useState<Duties>(
    last ?? { from: current, kdv: true, kdv2: false, muhtasar: "aylik", sgk: true, gecici: true, defter: true },
  );
  const [from, setFrom] = useState(current);
  const { busy, error, setError, run } = useSubmit(onFail);
  const text = (key: Exclude<keyof typeof form, "type" | "bookType" | "invoiceType" | "ended">) => ({
    value: form[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((value) => ({ ...value, [key]: event.target.value })),
  });
  const toggle = (key: "kdv" | "kdv2" | "sgk" | "gecici") => ({
    checked: duties[key],
    onChange: (checked: boolean) => setDuties((value) => ({ ...value, [key]: checked })),
  });
  const changed = !last || !sameDuties(last, duties);
  const badNumber = (value: string, length: number) =>
    value && !(value.length === length && isValidTaxId(value)) ? `${length} haneli numara doğru görünmüyor, kontrol edin` : undefined;

  function submit() {
    const fee = form.fee.trim() ? parseAmount(form.fee) : null;
    const ledgerFee = form.ledgerFee.trim() ? parseAmount(form.ledgerFee) : null;
    if ((form.fee.trim() && fee === null) || (form.ledgerFee.trim() && ledgerFee === null)) {
      setError("Ücreti rakamla yazın, örneğin 8.500");
      return;
    }
    if (client?.ledgerFee && !ledgerFee) {
      setError("e-Defter ücretini silmek için Cari Hesap’taki e-Defter ücretleri penceresini kullanın");
      return;
    }
    // Yeni bilgiler seçilen aydan başlar; önceki ayların listesi değişmez.
    const history = client?.duties ?? [];
    const nextDuties = !client
      ? [{ ...duties, from }]
      : changed
        ? [...history.filter((item) => item.from < from), { ...duties, from }]
        : history;
    const { ended, ...rest } = form;
    const saved: OfficeClient = {
      ...rest,
      id: client?.id ?? crypto.randomUUID(),
      name: form.name.trim(),
      taxNo: form.taxNo.replace(/\s/g, ""),
      tckn: form.tckn.replace(/\s/g, ""),
      fee,
      ledgerFee,
      endMonth: ended ? (client?.endMonth ?? current) : null,
      duties: nextDuties,
    };
    void run(async () => {
      await saveClient(saved);
      onSaved(saved);
    });
  }

  const starts = Array.from({ length: 27 }, (_, index) => addMonths(current, index - 14));
  return (
    <Modal wide title={client ? "Mükellefi düzenle" : "Mükellef ekle"} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); submit(); }} className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-2">
          <TextField label="Kısa ad" placeholder="Listede görünecek ad" required maxLength={80} {...text("name")} />
          <SelectField label="Tür" value={form.type} onChange={(event) => {
            const type = event.target.value as ClientType;
            setForm((value) => ({ ...value, type, bookType: type === "ŞAHIS" && value.type === "ŞAHIS" ? value.bookType : defaultBook(type) }));
          }} hint={form.type === "ŞAHIS" ? "Mart’ta gelir vergisi açılır" : "Nisan’da kurumlar vergisi açılır"}>
            {CLIENT_TYPES.map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
          </SelectField>
          <SelectField label="Defter türü" value={form.bookType} onChange={(event) => setForm((value) => ({ ...value, bookType: event.target.value as BookType }))}>
            <option value="">Seçin</option>
            {Object.entries(BOOK_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </SelectField>
          <SelectField label="Fatura" value={form.invoiceType} onChange={(event) => setForm((value) => ({ ...value, invoiceType: event.target.value as InvoiceType }))}>
            <option value="">Seçin</option>
            {Object.entries(INVOICE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </SelectField>
          <div className="sm:col-span-2"><TextField label="Tam unvan" optional placeholder="Ticaret sicilindeki unvan" maxLength={300} {...text("fullName")} /></div>
          <TextField label="Vergi numarası" optional placeholder="10 hane" inputMode="numeric" maxLength={20} hint={badNumber(form.taxNo.replace(/\s/g, ""), 10)} {...text("taxNo")} />
          <TextField label="TC kimlik numarası" optional placeholder="11 hane" inputMode="numeric" maxLength={20} hint={badNumber(form.tckn.replace(/\s/g, ""), 11)} {...text("tckn")} />
        </section>

        <section className="rounded-2xl border border-slate-200 px-4 py-3 sm:px-5">
          <h3 className="font-semibold">Verdiği beyannameler</h3>
          <div className="mt-1 grid gap-x-8 sm:grid-cols-2">
            <SwitchField label="KDV 1" hint="Her ay" {...toggle("kdv")} />
            <SwitchField label="KDV 2" hint="Her ay" {...toggle("kdv2")} />
            <SwitchField label="SGK" hint="Her ay" {...toggle("sgk")} />
            <SwitchField label="Geçici vergi" hint="Şubat, Mayıs, Ağustos, Kasım" {...toggle("gecici")} />
            {/* İkisinden yalnızca biri açık olabilir; birini açmak diğerini kapatır. */}
            <SwitchField label="3 aylık e-berat" hint={form.type === "ŞAHIS" ? "Nisan, Haziran, Eylül, Aralık" : "Mayıs, Haziran, Eylül, Aralık"} checked={duties.defter && !duties.defterAylik} onChange={(checked) => setDuties((value) => ({ ...value, defter: checked, defterAylik: false }))} />
            <SwitchField label="Aylık e-berat" hint="Her ay" checked={duties.defter && Boolean(duties.defterAylik)} onChange={(checked) => setDuties((value) => ({ ...value, defter: checked, defterAylik: checked }))} />
          </div>
          <div className="grid gap-4 pb-2 pt-3 sm:grid-cols-2">
            <SelectField label="Muhtasar" value={duties.muhtasar} onChange={(event) => setDuties((value) => ({ ...value, muhtasar: event.target.value as Duties["muhtasar"] }))}>
              <option value="aylik">Aylık</option>
              <option value="uc">3 aylık (Ocak, Nisan, Temmuz, Ekim)</option>
              <option value="yok">Vermiyor</option>
            </SelectField>
            {changed ? (
              <SelectField label={client ? "Değişiklik hangi listeden başlasın?" : "Takip hangi listeden başlasın?"} hint="Önceki ayların listesi değişmez" value={from} onChange={(event) => setFrom(event.target.value)}>
                {starts.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
              </SelectField>
            ) : null}
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField label="Telefon" optional placeholder="05xx xxx xx xx" type="tel" maxLength={40} {...text("phone")} />
          <TextField label="E-posta" optional placeholder="ornek@firma.com" type="email" maxLength={120} {...text("email")} />
          <div className="sm:col-span-2"><TextField label="Adres" optional placeholder="Merkez adresi" maxLength={500} {...text("address")} /></div>
          <TextField label="Ticaret sicil numarası" optional placeholder="Sicil no" maxLength={40} {...text("tradeNo")} />
          <TextField label="Mersis numarası" optional placeholder="16 hane" maxLength={40} {...text("mersis")} />
          <TextField label="SGK işyeri sicil numarası" optional placeholder="26 hane" hint="Birden çoksa virgülle ayırın" maxLength={300} {...text("workplaces")} />
          <TextField label="Sermaye" optional placeholder="50000" maxLength={40} {...text("capital")} />
          <TextField label="Aylık ücret" optional placeholder="0,00" suffix="TL" inputMode="decimal" {...text("fee")} />
          <TextField label="e-Defter ücreti (yıllık)" optional placeholder="0,00" suffix="TL" inputMode="decimal" {...text("ledgerFee")} />
          <div className="sm:col-span-2"><TextAreaField label="Not" optional placeholder="Bu mükellefle ilgili hatırlamak istedikleriniz" maxLength={2000} {...text("note")} /></div>
        </section>

        {client ? (
          <SwitchField
            label="Bu mükellefin takibi bitti"
            hint={form.ended ? `${monthLabel(client.endMonth ?? current)} listesinden sonra çıkmaz, kayıtları silinmez` : "Defterini bıraktıysanız açın"}
            checked={form.ended}
            onChange={(ended) => setForm((value) => ({ ...value, ended }))}
          />
        ) : null}
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-12 w-full text-base">{client ? "Değişiklikleri kaydet" : "Mükellefi ekle"}</Button>
      </form>
    </Modal>
  );
}

const SECRET_FIELDS: Array<[keyof Secrets, string, string]> = [
  ["gibUser", "Vergi dairesi kullanıcı kodu", "Kullanıcı kodu"],
  ["gibPassword", "Vergi dairesi şifresi", "Şifre"],
  ["sgkUser", "SGK kullanıcı adı", "Kullanıcı adı"],
  ["sgkCode", "SGK işyeri kodu", "Kod"],
  ["sgkSystem", "SGK sistem şifresi", "Sistem şifresi"],
  ["sgkWorkplace", "SGK işyeri şifresi", "İşyeri şifresi"],
];

export function SecretsForm({ client, onClose, onSaved, onFail }: {
  client: OfficeClient;
  onClose: () => void;
  onSaved: () => void;
  onFail: (cause: unknown) => void;
}) {
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const { busy, error, setError, run } = useSubmit(onFail);
  useEffect(() => {
    let active = true;
    loadSecrets(client.id).then(
      (value) => active && setSecrets(value),
      (cause) => active && setError(messageOf(cause)),
    );
    return () => { active = false; };
  }, [client.id, setError]);

  return (
    <Modal title="Giriş bilgilerini değiştir" description={client.name} onClose={onClose}>
      {secrets ? (
        <form
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => { await saveSecrets(client.id, secrets); onSaved(); });
          }}
          className="space-y-4"
        >
          {SECRET_FIELDS.map(([key, label, placeholder]) => (
            <TextField
              key={key}
              label={label}
              placeholder={placeholder}
              maxLength={100}
              autoComplete="off"
              value={secrets[key]}
              onChange={(event) => setSecrets({ ...secrets, [key]: event.target.value })}
            />
          ))}
          {error ? <Alert tone="err">{error}</Alert> : null}
          <Button type="submit" busy={busy} className="h-12 w-full text-base">Giriş bilgilerini kaydet</Button>
        </form>
      ) : error ? <Alert tone="err">{error}</Alert> : <div className="flex justify-center py-12 text-[#21579f]"><Spinner className="h-7 w-7" /></div>}
    </Modal>
  );
}

export function ImportForm({ onClose, onDone, onFail }: {
  onClose: () => void;
  onDone: (added: number) => void;
  onFail: (cause: unknown) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [reading, setReading] = useState(false);
  const { busy, error, setError, run } = useSubmit(onFail);

  async function read(next: File) {
    setFile(next);
    setPreview(null);
    setError("");
    setReading(true);
    try {
      setPreview(await sendWorkbook(next, false));
    } catch (cause) {
      setError(messageOf(cause));
      onFail(cause);
    } finally {
      setReading(false);
    }
  }

  const fresh = preview?.rows.filter((row) => !row.exists) ?? [];
  const warned = fresh.filter((row) => row.warnings.length);
  return (
    <Modal wide title="Excel’den aktar" description="Önce ne geleceğini görürsünüz, onaylayınca kaydedilir." onClose={onClose}>
      <label className="flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 p-4 transition hover:border-[#21579f] hover:bg-[#21579f]/5 focus-within:border-[#21579f] focus-within:ring-4 focus-within:ring-[#21579f]/15">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
          {reading ? <Spinner /> : <FiFileText className="h-6 w-6" aria-hidden />}
        </span>
        <span className="min-w-0">
          <span className="block font-medium">{reading ? "Excel okunuyor" : file ? "Başka dosya seç" : "Aylık takip Excel’ini seç"}</span>
          <span className="block truncate text-sm text-slate-500">{file?.name ?? "Mükellef Ana Liste sayfası olan .xlsx dosyası"}</span>
        </span>
        <input
          type="file"
          accept=".xlsx"
          className="sr-only"
          onChange={(event) => {
            const next = event.target.files?.[0];
            event.target.value = "";
            if (next) {
              void read(next);
            }
          }}
        />
      </label>

      <div className="mt-4 space-y-4">
        {error ? <Alert tone="err">{error}</Alert> : null}
        {preview ? (
          <>
            <Alert tone={fresh.length ? "ok" : "info"}>
              {fresh.length
                ? `${fresh.length} mükellef eklenecek. İşaretler ${monthLabel(preview.month)} listesine yazılacak.`
                : "Bu dosyadaki mükelleflerin hepsi panelde var."}
              {preview.rows.length > fresh.length && fresh.length ? ` ${preview.rows.length - fresh.length} mükellef zaten kayıtlı, onlara dokunulmayacak.` : ""}
            </Alert>
            {warned.length ? (
              <Alert tone="warn">
                <p className="font-medium">Kontrol etmeniz gerekenler</p>
                <ul className="mt-1 space-y-1">
                  {warned.map((row) => <li key={row.name}><strong className="font-semibold">{row.name}:</strong> {row.warnings.join("; ")}</li>)}
                </ul>
              </Alert>
            ) : null}
            <div className="overflow-hidden rounded-2xl border border-slate-200"><TableScroll className="max-h-72 overflow-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="sticky top-0 bg-slate-100 text-slate-600">
                  <tr><th className="px-4 py-2 font-medium">Mükellef</th><th className="px-2 py-2 font-medium">Beyannameler</th><th className="px-2 py-2 font-medium">Onaylı</th><th className="px-4 py-2 font-medium">Şifreler</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.rows.map((row, index) => (
                    <tr key={`${row.name}${index}`} className={row.exists ? "text-slate-400" : ""}>
                      <td className="px-4 py-2 font-medium">{row.name}<span className="block text-xs font-normal">{row.exists ? "Zaten kayıtlı" : TYPE_LABELS[row.type as ClientType]}</span></td>
                      <td className="px-2 py-2">{row.duties.join(", ")}</td>
                      <td className="px-2 py-2 tabular-nums">{row.approved}</td>
                      <td className="px-4 py-2">{[row.hasGib ? "GİB" : "", row.hasSgk ? "SGK" : ""].filter(Boolean).join(", ") || "Yok"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll></div>
            {fresh.length && file ? (
              <Button
                icon={FiUpload}
                busy={busy}
                className="h-12 w-full text-base"
                onClick={() => void run(async () => { onDone((await sendWorkbook(file, true)).added); })}
              >
                {fresh.length} mükellefi ekle
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </Modal>
  );
}
