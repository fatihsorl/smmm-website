"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { FiBriefcase, FiFileText, FiLock, FiPhone, FiUploadCloud, FiUser } from "react-icons/fi";
import { readReceipt } from "@/components/masraf/read-receipt";
import { ReceiptImage } from "@/components/masraf/statement";
import { CATEGORIES } from "@/components/masraf/visuals";
import { Alert, Button, Card, PasswordField, SelectField, Spinner, TextField } from "@/components/panel/ui";
import {
  messageOf,
  parseAmount,
  postJson,
  todayIso,
  type Client,
  type Entry,
} from "@/lib/masraf-store";
import { compressImage, isPdfFile } from "@/lib/upload-files";

type FormProps = { busy: boolean; error: string; onCancel: () => void };

function FormFooter({
  busy,
  disabled = false,
  error,
  submitLabel,
  onCancel,
}: FormProps & { disabled?: boolean; submitLabel: string }) {
  return (
    <>
      {error ? <Alert tone="err">{error}</Alert> : null}
      <div className="flex gap-3 pt-1">
        <Button variant="neutral" className="flex-1" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" className="flex-1" busy={busy} disabled={disabled}>
          {busy ? "Kaydediliyor" : submitLabel}
        </Button>
      </div>
    </>
  );
}

export function ClientForm({ onSave, ...props }: FormProps & { onSave: (client: Client) => void }) {
  // Kayıt tekrar denenirse aynı kimlik gider, sunucu ikinci kez eklemez.
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [caseNo, setCaseNo] = useState("");

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) {
          onSave({ id, name: name.trim(), phone: phone.trim(), caseNo: caseNo.trim() });
        }
      }}
    >
      <TextField
        label="Ad soyad veya unvan"
        icon={FiUser}
        placeholder="Örn. Ayşe Yılmaz"
        required
        maxLength={300}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <TextField
        label="Dosya no"
        optional
        icon={FiBriefcase}
        placeholder="Örn. 2026/123"
        maxLength={100}
        value={caseNo}
        onChange={(event) => setCaseNo(event.target.value)}
      />
      <TextField
        label="Cep telefonu"
        optional
        hint="Yazarsanız masraf dökümü WhatsApp’ta doğrudan bu numaraya açılır."
        icon={FiPhone}
        type="tel"
        placeholder="05xx xxx xx xx"
        maxLength={40}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
      />
      <FormFooter {...props} submitLabel="Müvekkili kaydet" />
    </form>
  );
}

export function EntryForm({
  type,
  clients,
  clientId: initialClientId,
  onSave,
  ...props
}: FormProps & {
  type: Entry["type"];
  clients: Client[];
  clientId: string;
  onSave: (entry: Entry, receipt: File | null) => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const [clientId, setClientId] = useState(initialClientId);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso);
  const [category, setCategory] = useState("");
  const [seller, setSeller] = useState("");
  const [receiptNo, setReceiptNo] = useState("");
  const [note, setNote] = useState("");
  const [filled, setFilled] = useState(0);
  const [amountError, setAmountError] = useState("");
  const isExpense = type === "masraf";

  async function pickReceipt(file: File | undefined) {
    if (!file || reading) {
      return;
    }
    setReading(true);
    setMessage(null);
    setReceipt(file);
    try {
      const small = await compressImage(file);
      setReceipt(small);
      const result = await readReceipt(small);
      setAmount(result.total ? (result.total / 100).toFixed(2).replace(".", ",") : "");
      setDate(result.date);
      setSeller(result.seller);
      setReceiptNo(result.receiptNo);
      setFilled((count) => count + 1);
      setMessage(
        result.warnings.length
          ? { tone: "warn", text: `Fiş okundu, şunlara bakın: ${result.warnings.join(" · ")}` }
          : { tone: "ok", text: "Fiş okundu. Bilgileri kontrol edip kaydedin." },
      );
    } catch (cause) {
      setMessage({
        tone: "warn",
        text: `${messageOf(cause)} Fiş eklendi, bilgileri elle yazabilirsiniz.`,
      });
    } finally {
      setReading(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseAmount(amount);
    if (parsed === null) {
      setAmountError("Tutarı 1.250,50 şeklinde yazın.");
      return;
    }
    onSave(
      {
        id,
        clientId,
        type,
        date,
        amount: parsed,
        category: isExpense ? category : "",
        seller: seller.trim(),
        receiptNo: receiptNo.trim(),
        note: note.trim(),
        receiptName: null,
        receiptType: null,
      },
      receipt,
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {isExpense ? (
        <div className="space-y-3">
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              void pickReceipt(event.dataTransfer.files[0]);
            }}
            className={`group flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-4 transition duration-200 focus-within:border-[#21579f] focus-within:ring-4 focus-within:ring-[#21579f]/15 hover:border-[#21579f] ${
              dragOver ? "scale-[1.02] border-[#21579f] bg-sky-50" : "border-slate-200 bg-slate-50"
            }`}
          >
            {receipt && !isPdfFile(receipt) ? (
              <motion.span
                layout
                initial={{ opacity: 0, scale: 0.6, rotate: -10 }}
                animate={{ opacity: 1, scale: 1, rotate: reading ? 0 : -3 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                className={`relative shrink-0 overflow-hidden rounded-xl bg-white shadow-lg ${reading ? "h-40 w-28" : "h-24 w-[4.5rem]"}`}
              >
                <ReceiptImage file={receipt} alt="Eklenen fiş" className="h-full w-full object-cover object-top" />
                {reading ? (
                  <motion.span
                    aria-hidden
                    initial={{ top: "-35%" }}
                    animate={{ top: "100%" }}
                    transition={{ duration: 1.3, ease: "easeInOut", repeat: Infinity, repeatType: "reverse" }}
                    className="absolute inset-x-0 h-1/3 border-y border-sky-400 bg-sky-400/30"
                  />
                ) : null}
              </motion.span>
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#21579f] text-white shadow-lg shadow-[#21579f]/30 transition duration-200 group-hover:-translate-y-1">
                {receipt ? <FiFileText className="h-6 w-6" aria-hidden /> : <FiUploadCloud className="h-6 w-6" aria-hidden />}
              </span>
            )}
            <span className="min-w-0 text-sm">
              <span className="flex items-center gap-2 font-medium text-slate-900">
                {reading ? <Spinner className="h-4 w-4 text-[#21579f]" /> : null}
                {reading ? "Fiş okunuyor" : receipt ? "Fişi değiştir" : "Fiş fotoğrafı çekin veya dosya seçin"}
              </span>
              <span className="mt-0.5 block truncate text-slate-500">
                {reading ? "Birkaç saniye sürer" : receipt ? receipt.name : "Tutar, tarih ve satıcı kendiliğinden dolar"}
              </span>
            </span>
            <input
              type="file"
              accept="image/*,application/pdf"
              disabled={reading}
              className="sr-only"
              onChange={(event) => {
                void pickReceipt(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
        </div>
      ) : null}

      <SelectField
        label="Müvekkil"
        icon={FiUser}
        required
        value={clientId}
        onChange={(event) => setClientId(event.target.value)}
      >
        <option value="">Müvekkil seçin</option>
        {clients.map((client) => (
          <option key={client.id} value={client.id}>
            {client.name}{client.caseNo ? ` (${client.caseNo})` : ""}
          </option>
        ))}
      </SelectField>

      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Tutar"
          flash={filled}
          suffix="TL"
          required
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setAmountError("");
          }}
        />
        <TextField
          label="Tarih"
          flash={filled}
          type="date"
          required
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </div>

      {isExpense ? (
        <>
          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Masraf türü</legend>
            <div className="mt-1.5 grid grid-cols-4 gap-2">
              {CATEGORIES.map(({ name, icon: Icon }) => (
                <label
                  key={name}
                  className={`relative flex min-h-[4.75rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-center text-xs leading-tight transition duration-200 active:scale-95 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[#21579f]/25 ${
                    category === name
                      ? "border-[#21579f] bg-[#21579f] font-medium text-white shadow-md shadow-[#21579f]/25"
                      : "border-slate-200 text-slate-600 hover:-translate-y-0.5 hover:border-[#21579f]/50"
                  }`}
                >
                  {/* Görünmez ama yerinde: tarayıcının "birini seçin" uyarısı doğru yerde çıkar. */}
                  <input
                    type="radio"
                    name="category"
                    required
                    value={name}
                    checked={category === name}
                    onChange={() => setCategory(name)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                  <Icon className="h-5 w-5 shrink-0" aria-hidden />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <TextField
              label="Satıcı"
              flash={filled}
              placeholder="Firma adı"
              maxLength={300}
              value={seller}
              onChange={(event) => setSeller(event.target.value)}
            />
            <TextField
              label="Fiş no"
              flash={filled}
              placeholder="Örn. 0047"
              maxLength={60}
              value={receiptNo}
              onChange={(event) => setReceiptNo(event.target.value)}
            />
          </div>
        </>
      ) : null}

      <TextField
        label="Not"
        optional
        placeholder={isExpense ? "Örn. Ankara duruşması" : "Örn. Havale"}
        maxLength={1000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <FormFooter
        {...props}
        error={amountError || props.error}
        disabled={reading}
        submitLabel={isExpense ? "Masrafı kaydet" : "Ödemeyi kaydet"}
      />
    </form>
  );
}

export function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [status, setStatus] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      await postJson("/password", { current, next });
      setCurrent("");
      setNext("");
      setStatus({ tone: "ok", text: "Şifreniz değişti. Diğer cihazlarda yeniden giriş yapın." });
    } catch (cause) {
      setStatus({ tone: "err", text: messageOf(cause) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="max-w-xl p-5 sm:p-6">
      <h2 className="text-lg font-medium">Şifre değiştir</h2>
      <p className="mt-1 text-sm text-slate-500">Şifreniz değişince diğer cihazlardaki oturumlar kapanır.</p>
      <form onSubmit={submit} className="mt-5 space-y-5">
        <PasswordField
          label="Şu anki şifre"
          icon={FiLock}
          placeholder="Şu anki şifreniz"
          autoComplete="current-password"
          required
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
        <PasswordField
          label="Yeni şifre"
          hint="En az 10 karakter"
          icon={FiLock}
          placeholder="Yeni şifreniz"
          autoComplete="new-password"
          required
          minLength={10}
          value={next}
          onChange={(event) => setNext(event.target.value)}
        />
        {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
        <Button type="submit" busy={busy}>Şifreyi değiştir</Button>
      </form>
    </Card>
  );
}
