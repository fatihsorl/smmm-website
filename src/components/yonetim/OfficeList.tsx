"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiBriefcase, FiCopy, FiPlus, FiTrash2 } from "react-icons/fi";
import { Alert, Button, Card, EmptyState, Modal, PageHeader, Spinner, SwitchField, TextField, Toast } from "@/components/panel/ui";
import { addOffice, deleteOffice, loadOffices, resetOfficePassword, saveOffice, SessionExpired } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import { formatDate, messageOf } from "@/lib/masraf-store";
import type { NewLogin, OfficeRow } from "@/lib/office/types";

type Dialog = { type: "add" } | { type: "edit"; office: OfficeRow } | { type: "login"; login: NewLogin; name: string };

/** Paneli kullanan diğer ofisler. Mükellefleri burada görünmez, yalnızca hesap bilgileri ve sayılar vardır. */
export default function OfficeList({ onExpired }: { onExpired: () => void }) {
  const [offices, setOffices] = useState<OfficeRow[] | null>(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const clearNotice = useCallback(() => setNotice(""), []);
  const fail = useCallback((cause: unknown) => {
    if (cause instanceof SessionExpired) {
      onExpired();
    }
  }, [onExpired]);
  const load = useCallback(async () => {
    try {
      setOffices(await loadOffices());
      setError("");
    } catch (cause) {
      fail(cause);
      setError(messageOf(cause));
    }
  }, [fail]);
  useEffect(() => void load(), [load]);

  const close = () => setDialog(null);
  const add = <Button icon={FiPlus} onClick={() => setDialog({ type: "add" })}>Ofis aç</Button>;
  return (
    <>
      <PageHeader title="Ofisler" description="Paneli kullanan diğer müşavirler. Mükelleflerini yalnızca kendileri görür." actions={offices?.length ? add : undefined} />
      {error ? <div className="mb-4 space-y-3"><Alert tone="err">{error}</Alert><Button onClick={() => void load()}>Tekrar dene</Button></div> : null}
      {offices === null ? (
        error ? null : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>
      ) : (
        <Card className="overflow-hidden">
          {offices.length ? (
            <ul className="divide-y divide-slate-200">
              {offices.map((office) => (
                <li key={office.id}>
                  <button type="button" onClick={() => setDialog({ type: "edit", office })} className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-4 text-left hover:bg-[#21579f]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] sm:px-5">
                    <span className="min-w-0">
                      <span className="font-semibold">{office.name}</span>
                      {office.active ? null : <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Kapalı</span>}
                      <span className="block break-words text-sm text-slate-600">{office.username}, {office.email}</span>
                    </span>
                    <span className="text-sm tabular-nums text-slate-600 sm:text-right">
                      {office.clients} mükellef, bu ay {office.files}/{office.receiptLimit} fiş
                      <span className="block">{formatDate(office.since)} tarihinde açıldı</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={FiBriefcase} title="Henüz başka ofis yok" description="Ofis açınca kullanıcı adı ve şifre hazırlanır, müşavire siz iletirsiniz." action={add} />
          )}
        </Card>
      )}
      {createPortal(
        <>
          <AnimatePresence>
            {dialog?.type === "add" || dialog?.type === "edit" ? (
              <OfficeFormDialog
                key="form"
                office={dialog.type === "edit" ? dialog.office : null}
                onClose={close}
                onFail={fail}
                onLogin={(login, name) => { setDialog({ type: "login", login, name }); void load(); }}
                onSaved={(message) => { close(); setNotice(message); void load(); }}
              />
            ) : null}
            {dialog?.type === "login" ? <LoginDialog key="login" login={dialog.login} name={dialog.name} onClose={close} onNotice={setNotice} /> : null}
          </AnimatePresence>
          <Toast message={notice} onDone={clearNotice} />
        </>,
        document.body,
      )}
    </>
  );
}

function OfficeFormDialog({ office, onClose, onFail, onLogin, onSaved }: {
  office: OfficeRow | null;
  onClose: () => void;
  onFail: (cause: unknown) => void;
  onLogin: (login: NewLogin, name: string) => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(office?.name ?? "");
  const [email, setEmail] = useState(office?.email ?? "");
  const [username, setUsername] = useState("");
  const [limit, setLimit] = useState(String(office?.receiptLimit ?? 300));
  const [active, setActive] = useState(office?.active ?? true);
  const [software, setSoftware] = useState(office?.software ?? false);
  const [asking, setAsking] = useState<"password" | "remove" | null>(null);
  const [typed, setTyped] = useState("");
  const { busy, error, run } = useSubmit(onFail);

  async function submit() {
    const values = { name, email, receiptLimit: Number(limit) };
    if (office) {
      await run(() => saveOffice({ ...values, id: office.id, active, software }), () => onSaved("Ofis kaydedildi"));
    } else {
      await run(async () => onLogin(await addOffice({ ...values, username }), name), () => undefined);
    }
  }

  return (
    <Modal title={office ? office.name : "Ofis aç"} description={office ? `Kullanıcı adı: ${office.username}` : undefined} onClose={onClose}>
      <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <TextField label="Ofis adı" hint="Hatırlatma maillerinde gönderen olarak görünür" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        <TextField label="E-posta" hint="Mükelleflerin yanıtları buraya gelir" type="email" required maxLength={120} value={email} onChange={(event) => setEmail(event.target.value)} />
        {office ? null : (
          <TextField label="Kullanıcı adı" hint="Sonradan değişmez" placeholder="ornek.musavirlik" autoCapitalize="none" autoComplete="off" spellCheck={false} required maxLength={30} value={username} onChange={(event) => setUsername(event.target.value)} />
        )}
        <TextField label="Aylık fiş sınırı" hint="Fiş okuma size ücret yazar" inputMode="numeric" pattern="[0-9]+" required value={limit} onChange={(event) => setLimit(event.target.value)} />
        {office ? <SwitchField label="Yazılım işi ekranları" hint="İş, danışan ve ödeme takibi açılır; muhasebe bölümleri menüde altta toplanır." checked={software} onChange={setSoftware} /> : null}
        {office ? <SwitchField label="Hesap açık" hint="Kapatınca giriş yapamaz, verisi silinmez." checked={active} onChange={setActive} /> : null}
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="w-full">{office ? "Kaydet" : "Ofisi aç"}</Button>
        {office ? (
          asking === "password" ? (
            <div className="space-y-3 rounded-xl border border-slate-200 p-4">
              <p className="text-sm text-slate-600">Eski şifre geçmez olur ve açık oturumlar kapanır.</p>
              <div className="flex gap-2">
                <Button variant="neutral" className="flex-1" onClick={() => setAsking(null)}>Vazgeç</Button>
                <Button variant="outline" className="flex-1" busy={busy} onClick={() => void run(async () => onLogin(await resetOfficePassword(office.id), office.name), () => undefined)}>Şifreyi yenile</Button>
              </div>
            </div>
          ) : asking === "remove" ? (
            <div className="space-y-3 rounded-xl border border-red-200 p-4">
              <p className="text-sm text-slate-700">Ofisin girişi, {office.clients} mükellefi ve bütün kayıtları silinir, geri getirilemez. Yalnızca girişini kapatmak isterseniz “Hesap açık” ayarını kapatın.</p>
              <TextField label="Silmek için ofis adını yazın" placeholder={office.name} autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
              <div className="flex gap-2">
                <Button variant="neutral" className="flex-1" onClick={() => setAsking(null)}>Vazgeç</Button>
                <Button variant="danger" icon={FiTrash2} className="flex-1" busy={busy} disabled={typed.trim() !== office.name} onClick={() => void run(() => deleteOffice(office.id, office.name), () => onSaved(`${office.name} silindi`))}>Ofisi sil</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" className="flex-1" onClick={() => setAsking("password")}>Yeni şifre hazırla</Button>
              <Button variant="neutral" icon={FiTrash2} className="flex-1" onClick={() => setAsking("remove")}>Ofisi sil</Button>
            </div>
          )
        ) : null}
      </form>
    </Modal>
  );
}

function LoginDialog({ login, name, onClose, onNotice }: { login: NewLogin; name: string; onClose: () => void; onNotice: (message: string) => void }) {
  const text = `Adres: ${window.location.origin}/giris\nKullanıcı adı: ${login.username}\nŞifre: ${login.password}`;
  return (
    <Modal title="Giriş bilgileri" description={name} onClose={onClose}>
      <pre className="select-text whitespace-pre-wrap break-words rounded-xl bg-slate-100 p-4 font-sans text-base leading-relaxed">{text}</pre>
      <p className="mt-3 text-sm text-slate-600">Bu şifre bir daha gösterilmez. İlk girişte Ayarlar’dan değiştirmesini isteyin.</p>
      <div className="mt-5 flex gap-2">
        <Button variant="neutral" className="flex-1" onClick={onClose}>Kapat</Button>
        <Button icon={FiCopy} className="flex-1" onClick={() => void navigator.clipboard.writeText(text).then(() => onNotice("Giriş bilgileri kopyalandı"), () => onNotice("Kopyalanamadı, elle seçin"))}>Kopyala</Button>
      </div>
    </Modal>
  );
}
