"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FiArchive, FiBookOpen, FiBriefcase, FiCheckSquare, FiClipboard, FiClock, FiCode, FiCreditCard, FiDollarSign, FiFileText, FiInbox, FiKey, FiLock, FiMail, FiRepeat, FiSend, FiSettings, FiUpload, FiUser, FiUsers } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import { PanelLoading, PanelShell } from "@/components/panel/PanelShell";
import { Alert, Button, buttonClass, Card, EmptyState, PageHeader, PasswordField, TextField } from "@/components/panel/ui";
import InvoiceCompare from "@/components/yonetim/InvoiceCompare";
import InvoiceUpload from "@/components/yonetim/InvoiceUpload";
import OfficeApp from "@/components/yonetim/OfficeApp";
import OfficeList from "@/components/yonetim/OfficeList";
import { catchInstall } from "@/components/yonetim/OfficeSettings";
import OfficeWork from "@/components/yonetim/OfficeWork";
import { loadSession, login, logout, SessionExpired } from "@/components/yonetim/store";
import { OFFICE_LOGO } from "@/lib/panel-icons";
import type { SessionInfo } from "@/lib/office/types";

const SUBTITLE = "Yönetim paneli";

/** Yazılım işi yapan ofisin menüsü; muhasebe bölümleri altta tek başlıkta toplanır. */
const WORK_ITEMS = [
  { key: "jobs" as const, label: "İşler", icon: FiCode },
  { key: "customers" as const, label: "Danışanlar", icon: FiUsers },
  { key: "payments" as const, label: "Ödemeler", icon: FiDollarSign },
];
const NAV_ITEMS = [
  { key: "clients" as const, label: "Mükellefler", icon: FiUsers, admin: false },
  { key: "board" as const, label: "Beyannameler", icon: FiCheckSquare, admin: false },
  { key: "papers" as const, label: "Evrak takibi", icon: FiInbox, admin: false },
  { key: "deadlines" as const, label: "Süreli işler", icon: FiClock, admin: false },
  { key: "ebeyan" as const, label: "e-Beyan karşılaştır", icon: FiClipboard, admin: false },
  { key: "slips" as const, label: "Tahakkuk gönder", icon: FiSend, admin: false },
  { key: "receipts" as const, label: "E-SMM", icon: FiFileText, admin: false },
  { key: "cari" as const, label: "Cari Hesap", icon: FiCreditCard, admin: false },
  { key: "mail" as const, label: "Hatırlatma mailleri", icon: FiMail, admin: false },
  { key: "upload" as const, label: "Fatura yükle", icon: FiUpload, admin: false },
  { key: "compare" as const, label: "Excel karşılaştır", icon: FiRepeat, admin: false },
  { key: "archive" as const, label: "Geçmiş aylar", icon: FiArchive, admin: false },
  { key: "offices" as const, label: "Ofisler", icon: FiBriefcase, admin: true },
  { key: "vault" as const, label: "Şifreler", icon: FiKey, admin: false, bottom: true },
  { key: "settings" as const, label: "Ayarlar", icon: FiSettings, admin: false, bottom: true },
  { key: "notes" as const, label: "Notlar", icon: FiBookOpen, admin: false, bottom: true },
];

function Login({ notice, onDone }: { notice: string; onDone: () => Promise<void> }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await login(username, password);
      await onDone();
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col bg-white px-5 text-[#14202e] sm:items-center sm:justify-center">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="w-full max-w-sm space-y-5 py-12"
      >
        <Link href="/" className="inline-block">
          <Image src={OFFICE_LOGO} alt="Soral Danışmanlık yönetim paneli ana sayfa" width={72} height={72} unoptimized className="-ml-1 h-[72px] w-[72px]" priority />
        </Link>
        <h1 className="pb-2 text-4xl font-bold tracking-tight">Panele girin</h1>
      <TextField
        label="Kullanıcı adı"
        icon={FiUser}
        placeholder="Kullanıcı adınızı yazın"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={username}
        onChange={(event) => setUsername(event.target.value)}
      />
      <PasswordField
        label="Şifre"
        icon={FiLock}
        placeholder="Şifrenizi yazın"
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-14 w-full text-base">
          {busy ? "Giriş yapılıyor" : "Panele gir"}
        </Button>
        <p className="text-sm text-[#5c6b7e]">Şifrenizi unuttuysanız Soral Danışmanlık’ı arayın.</p>
      </form>
    </main>
  );
}

type View = (typeof NAV_ITEMS)[number]["key"] | (typeof WORK_ITEMS)[number]["key"];
/** view boşsa ofisin ilk bölümü açılır. */
type Place = { view: View | null; clientId: string | null };
const START: Place = { view: null, clientId: null };

/** Bulunulan yer adreste durur (#clients/kimlik); sayfa yenilense de aynı yer açılır, geri tuşu panelde kalır. */
function readPlace(): Place {
  const [key, clientId] = window.location.hash.slice(1).split("/");
  const item = [...WORK_ITEMS, ...NAV_ITEMS].find((entry) => entry.key === key);
  return item ? { view: item.key, clientId: clientId || null } : START;
}
const hashOf = ({ view, clientId }: Place) => `#${view ?? ""}${clientId ? `/${clientId}` : ""}`;

/** Fiş okuma ve Excel karşılaştırma sunucuda çalıştığı için demoda yalnızca anlatılır. */
function DemoClosed({ title, description }: { title: string; description: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card><EmptyState icon={FiLock} title="Bu bölüm demoda kapalı" description={description} action={<a href={DEMO_REQUEST} className={buttonClass()}>Canlı gösterim isteyin</a>} /></Card>
    </>
  );
}

const DEMO_HOME = "/muhasebe-paneli";
const DEMO_REQUEST = `${DEMO_HOME}#iste`;

export default function YonetimApp({ demo = false }: { demo?: boolean }) {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  /** Oturum düşünce de fatura sayfaları arkada durur; okunmuş fişler kaybolmaz. Çıkışta ya da başka ofis girince silinir. */
  const [started, setStarted] = useState(false);
  const [office, setOffice] = useState<SessionInfo["office"]>(null);
  const [notice, setNotice] = useState("");
  const [place, setPlace] = useState<Place>(START);
  const shown = useRef<Place | null>(null);
  const listTop = useRef(0);
  const { view, clientId } = place;

  const enter = useCallback((value: SessionInfo["office"]) => {
    setAuthenticated(Boolean(value));
    if (value) {
      setOffice(value);
      setStarted(true);
    }
  }, []);

  useEffect(catchInstall, []);
  useEffect(() => {
    const follow = () => setPlace(readPlace());
    follow();
    window.addEventListener("popstate", follow);
    loadSession().then(enter, (cause) => {
      setNotice(messageOf(cause));
      setAuthenticated(false);
    });
    return () => window.removeEventListener("popstate", follow);
  }, [enter]);

  // Karttan dönünce liste kalınan satırda açılır; başka bölüme geçince baştan başlar.
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = place;
    if (before && hashOf(before) !== hashOf(place)) {
      const back = before.view === place.view && before.clientId && !place.clientId;
      window.scrollTo({ top: back ? listTop.current : 0, behavior: "instant" });
    }
  }, [place]);

  function go(next: Place) {
    if (hashOf(next) === hashOf(place)) {
      return;
    }
    if (next.clientId && !clientId) {
      listTop.current = window.scrollY;
    }
    setPlace(next);
    window.history.pushState(null, "", hashOf(next));
  }

  const expire = useCallback(() => {
    setNotice("Oturum süresi doldu, tekrar giriş yapın.");
    setAuthenticated(false);
  }, []);
  const failInvoice = useCallback((cause: unknown) => {
    if (cause instanceof SessionExpired) {
      expire();
    }
  }, [expire]);

  async function leave() {
    if (demo) {
      window.location.assign(DEMO_HOME);
      return;
    }
    const message = await logout().then(() => "", messageOf);
    setNotice(message);
    setStarted(false);
    setAuthenticated(false);
    setPlace(START);
    window.history.replaceState(null, "", window.location.pathname);
  }

  const software = Boolean(office?.software);
  const allowed = NAV_ITEMS.filter((item) => !item.admin || office?.admin);
  const items = software
    ? [...WORK_ITEMS, ...allowed.map((item) => (item.bottom ? item : { ...item, group: "Muhasebe" }))]
    : allowed;
  const page: View = view && items.some((item) => item.key === view) ? view : software ? "jobs" : "board";
  const open = (id: string | null) => go({ view: page, clientId: id });

  if (authenticated === null) {
    return <PanelLoading />;
  }
  return (
    <>
      {authenticated ? null : <Login notice={notice} onDone={async () => enter(await loadSession())} />}
      {started ? (
        <div key={office?.id} hidden={!authenticated}>
          <PanelShell
            logo={OFFICE_LOGO}
            subtitle={office && !office.admin ? office.name : SUBTITLE}
            items={items}
            active={page}
            // Menüler aynı veriyi kullanır; geçişte yeniden yüklenmesin.
            pageKey="office"
            rail
            onSelect={(next) => go({ view: next, clientId: null })}
            onLogout={() => void leave()}
          >
            {demo ? (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-[#0f2a4d]">
                <p>Örnek verili demo. İstediğinizi değiştirin; hiçbir şey kaydedilmez, mail gitmez.</p>
                <a href={DEMO_REQUEST} className="font-semibold text-[#21579f] underline underline-offset-4">Ofisim için isteyin</a>
              </div>
            ) : null}
            <div hidden={page === "upload" || page === "compare"}>
              {authenticated && (page === "jobs" || page === "customers" || page === "payments") ? (
                <OfficeWork view={page} customerId={clientId} onOpen={open} onExpired={expire} />
              ) : authenticated && page === "offices" ? (
                <OfficeList onExpired={expire} />
              ) : authenticated && page !== "offices" && page !== "jobs" && page !== "customers" && page !== "payments" ? (
                <OfficeApp view={page} clientId={clientId} onClient={open} onExpired={expire} />
              ) : null}
            </div>
            {/* Bölüm değişince okunan fişler ve karşılaştırma sonucu silinmez. */}
            <div hidden={page !== "upload"}>{demo ? <DemoClosed title="Fatura yükle" description="Fiş ve fatura fotoğraflarını yüklersiniz, bilgiler okunur ve GİB Excel’i hazırlanır." /> : <InvoiceUpload onFail={failInvoice} />}</div>
            <div hidden={page !== "compare"}>{demo ? <DemoClosed title="Excel karşılaştır" description="İki Excel dosyasını yüklersiniz, faturalar arasındaki farklar bulunur." /> : <InvoiceCompare onFail={failInvoice} />}</div>
          </PanelShell>
        </div>
      ) : null}
    </>
  );
}
