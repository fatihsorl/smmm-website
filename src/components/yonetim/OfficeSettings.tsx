"use client";

import { useEffect, useState } from "react";
import { FiLock, FiSmartphone } from "react-icons/fi";
import { Alert, Button, Card, PageHeader, PasswordField } from "@/components/panel/ui";
import MailSettings from "@/components/yonetim/MailSettings";
import { changePassword } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import type { OfficeData } from "@/lib/office/types";

/** Chrome ve Edge'in "uygulamayı yükle" isteği; Safari göndermez. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** İstek sayfa açılırken bir kez gelir; Ayarlar açılana kadar burada bekler. */
let pending: InstallEvent | null = null;
const CHANGED = "yonetim-yukle";
export function catchInstall() {
  const keep = (event: Event) => {
    event.preventDefault();
    pending = event as InstallEvent;
    window.dispatchEvent(new Event(CHANGED));
  };
  window.addEventListener("beforeinstallprompt", keep);
  return () => window.removeEventListener("beforeinstallprompt", keep);
}

export default function OfficeSettings({ data, onNotice, onFail }: { data: OfficeData; onNotice: (message: string) => void; onFail: (cause: unknown) => void }) {
  return (
    <>
      <PageHeader title="Ayarlar" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <MailSettings data={data} onNotice={onNotice} onFail={onFail} />
        <div className="min-w-0 space-y-4">
          <PasswordCard onNotice={onNotice} onFail={onFail} />
          <InstallCard />
        </div>
      </div>
    </>
  );
}

function PasswordCard({ onNotice, onFail }: { onNotice: (message: string) => void; onFail: (cause: unknown) => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { busy, error, run } = useSubmit(onFail);
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Şifremi değiştir</h2>
      <p className="mt-1 text-sm text-slate-600">Bu panele girerken yazdığınız şifre.</p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => changePassword(current, next), () => {
            setCurrent("");
            setNext("");
            onNotice("Şifre değişti");
          });
        }}
      >
        <PasswordField label="Şu anki şifre" icon={FiLock} placeholder="Şu anki şifreniz" autoComplete="current-password" required value={current} onChange={(event) => setCurrent(event.target.value)} />
        <PasswordField label="Yeni şifre" icon={FiLock} placeholder="En az 10 karakter" hint="Diğer cihazlardaki oturumlar kapanır" autoComplete="new-password" required minLength={10} value={next} onChange={(event) => setNext(event.target.value)} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="w-full">Şifreyi değiştir</Button>
      </form>
    </Card>
  );
}

function InstallCard() {
  const [ready, setReady] = useState(Boolean(pending));
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const update = () => setReady(Boolean(pending));
    update();
    window.addEventListener(CHANGED, update);
    return () => window.removeEventListener(CHANGED, update);
  }, []);

  async function install() {
    const event = pending;
    pending = null;
    setReady(false);
    if (event) {
      await event.prompt();
      setInstalled((await event.userChoice).outcome === "accepted");
    }
  }

  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Uygulama olarak aç</h2>
      {installed ? (
        <p className="mt-1 text-sm text-slate-600">Bu cihazda uygulama olarak ekli.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-600">Panel ana ekranda kendi simgesiyle durur, tarayıcı çubuğu olmadan açılır.</p>
          {ready ? <Button icon={FiSmartphone} className="mt-5 w-full" onClick={() => void install()}>Bu cihaza ekle</Button> : null}
          <dl className="mt-5 space-y-3 text-sm">
            <div>
              <dt className="font-semibold">iPhone</dt>
              <dd className="mt-0.5 text-slate-600">Bu sayfayı Safari’de açın. Sağ alttaki üç noktaya, “Paylaş”a, sonra “Ana Ekrana Ekle”ye dokunun. Üç nokta yoksa Paylaş, alttaki yukarı oklu kare simgedir.</dd>
            </div>
            <div>
              <dt className="font-semibold">Android</dt>
              <dd className="mt-0.5 text-slate-600">Chrome’da sağ üstteki üç noktaya, sonra “Ana ekrana ekle”ye dokunun.</dd>
            </div>
          </dl>
        </>
      )}
    </Card>
  );
}
