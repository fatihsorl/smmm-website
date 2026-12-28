"use client";

import { useEffect, useState } from "react";
import { FiLock, FiSmartphone } from "react-icons/fi";
import { Alert, Button, Card, PageHeader, PasswordField } from "@/components/panel/ui";
import { changePassword } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";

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

export default function OfficeSettings({ onNotice, onFail }: { onNotice: (message: string) => void; onFail: (cause: unknown) => void }) {
  return (
    <>
      <PageHeader title="Ayarlar" />
      <div className="max-w-lg space-y-4">
        <PasswordCard onNotice={onNotice} onFail={onFail} />
        <InstallCard />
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

/** Yükleme isteği gelmeyen tarayıcıda, kullanılan cihaza göre elle ekleme yolu. */
function manualSteps() {
  const agent = navigator.userAgent;
  if (/iPhone|iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) {
    return "Safari’de Paylaş’a, sonra “Ana Ekrana Ekle”ye dokunun. Paylaş’ı görmüyorsanız önce üç noktaya dokunun.";
  }
  return /Android/.test(agent)
    ? "Chrome’da sağ üstteki üç noktaya, sonra “Ana ekrana ekle”ye dokunun."
    : "Chrome ya da Edge’de adres çubuğunun sağındaki yükleme simgesine basın. Simge yoksa zaten ekli olabilir.";
}

/** Paneli telefona ya da masaüstüne uygulama gibi ekler; tanıtım panelinde ve uygulamanın içinde görünmez. */
function InstallCard() {
  const [steps, setSteps] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (document.querySelector('link[rel="manifest"]') && !window.matchMedia("(display-mode: standalone)").matches) {
      setSteps(manualSteps());
    }
    const update = () => setReady(Boolean(pending));
    update();
    window.addEventListener(CHANGED, update);
    return () => window.removeEventListener(CHANGED, update);
  }, []);

  async function install() {
    const event = pending;
    pending = null;
    setReady(false);
    await event?.prompt();
    if ((await event?.userChoice)?.outcome === "accepted") {
      setSteps("");
    }
  }

  return steps ? (
    <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="font-semibold">Uygulama olarak ekle</h2>
        <p className="mt-0.5 text-sm text-slate-600">{ready ? "Panel bu cihazda kendi simgesiyle açılır." : steps}</p>
      </div>
      {ready ? <Button variant="outline" icon={FiSmartphone} onClick={() => void install()}>Ekle</Button> : null}
    </Card>
  ) : null;
}
