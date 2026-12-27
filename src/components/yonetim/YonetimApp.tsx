"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FiArchive, FiBookOpen, FiCheckSquare, FiCreditCard, FiFileText, FiKey, FiLock, FiMail, FiRepeat, FiSettings, FiUpload, FiUsers } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import { LoginScreen, PanelLoading, PanelShell } from "@/components/panel/PanelShell";
import { buttonClass, Card, EmptyState, PageHeader, PasswordField } from "@/components/panel/ui";
import InvoiceCompare from "@/components/yonetim/InvoiceCompare";
import InvoiceUpload from "@/components/yonetim/InvoiceUpload";
import OfficeApp, { type OfficeView } from "@/components/yonetim/OfficeApp";
import { hasSession, login, logout, SessionExpired } from "@/components/yonetim/store";

const SUBTITLE = "Yönetim paneli";

const NAV_ITEMS = [
  { key: "board" as const, label: "Beyannameler", icon: FiCheckSquare },
  { key: "clients" as const, label: "Mükellefler", icon: FiUsers },
  { key: "receipts" as const, label: "E-SMM", icon: FiFileText },
  { key: "cari" as const, label: "Cari Hesap", icon: FiCreditCard },
  { key: "mail" as const, label: "Hatırlatma mailleri", icon: FiMail },
  { key: "upload" as const, label: "Fatura yükle", icon: FiUpload },
  { key: "compare" as const, label: "Excel karşılaştır", icon: FiRepeat },
  { key: "vault" as const, label: "Şifreler", icon: FiKey },
  { key: "archive" as const, label: "Geçmiş aylar", icon: FiArchive },
  { key: "settings" as const, label: "Ayarlar", icon: FiSettings },
  { key: "notes" as const, label: "Notlar", icon: FiBookOpen },
];

/** Giriş ekranındaki örnek ay listesi; kutular sırayla onaylanır. */
function ChecklistScene() {
  return (
    <ul aria-hidden className="mt-10 divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/5 px-5">
      {["KDV", "Muhtasar", "SGK", "Geçici vergi"].map((label, index) => (
        <li key={label} className="flex items-center justify-between py-3.5">
          <span>{label}</span>
          <motion.span
            initial={{ backgroundColor: "rgba(255,255,255,0)" }}
            animate={{ backgroundColor: "rgb(5,150,105)" }}
            transition={{ delay: 0.6 + index * 0.35, duration: 0.2 }}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/30"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <motion.path
                d="M5 12.5l4.5 4.5L19 7.5"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ delay: 0.6 + index * 0.35, duration: 0.3 }}
              />
            </svg>
          </motion.span>
        </li>
      ))}
    </ul>
  );
}

function Login({ notice, onDone }: { notice: string; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await login(password);
      onDone();
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  }

  return (
    <LoginScreen
      subtitle={SUBTITLE}
      eyebrow="Mali müşavir paneli"
      title="Hangi ay hangi beyanname, tek listede"
      description="Verilecekleri görün, onaylananı işaretleyin."
      formDescription="Mükelleflerinize ulaşmak için şifrenizi yazın."
      scene={<ChecklistScene />}
      error={error}
      busy={busy}
      onSubmit={() => void submit()}
    >
      <PasswordField
        label="Şifre"
        icon={FiLock}
        placeholder="Şifrenizi yazın"
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </LoginScreen>
  );
}

type Place = { view: OfficeView; clientId: string | null };
const START: Place = { view: "board", clientId: null };

/** Bulunulan yer adreste durur (#clients/kimlik); sayfa yenilense de aynı yer açılır, geri tuşu panelde kalır. */
function readPlace(): Place {
  const [key, clientId] = window.location.hash.slice(1).split("/");
  const item = NAV_ITEMS.find((entry) => entry.key === key);
  return item ? { view: item.key, clientId: clientId || null } : START;
}
const hashOf = ({ view, clientId }: Place) => `#${view}${clientId ? `/${clientId}` : ""}`;

/** Fiş okuma ve Excel karşılaştırma sunucuda çalıştığı için demoda yalnızca anlatılır. */
function DemoClosed({ title, description }: { title: string; description: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card><EmptyState icon={FiLock} title="Bu bölüm demoda kapalı" description={description} action={<a href={DEMO_REQUEST} className={buttonClass()}>Canlı gösterim isteyin</a>} /></Card>
    </>
  );
}

const DEMO_HOME = "/tr/muhasebe-paneli";
const DEMO_REQUEST = `${DEMO_HOME}#demo-iste`;

export default function YonetimApp({ demo = false }: { demo?: boolean }) {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  /** Oturum düşünce de fatura sayfaları arkada durur; okunmuş fişler kaybolmaz. Çıkışta silinir. */
  const [started, setStarted] = useState(false);
  const [notice, setNotice] = useState("");
  const [place, setPlace] = useState<Place>(START);
  const shown = useRef<Place | null>(null);
  const listTop = useRef(0);
  const { view, clientId } = place;

  const enter = useCallback((value: boolean) => {
    setAuthenticated(value);
    if (value) {
      setStarted(true);
    }
  }, []);

  useEffect(() => {
    const follow = () => setPlace(readPlace());
    follow();
    window.addEventListener("popstate", follow);
    hasSession().then(enter, (cause) => {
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

  if (authenticated === null) {
    return <PanelLoading />;
  }
  return (
    <>
      {authenticated ? null : <Login notice={notice} onDone={() => enter(true)} />}
      {started ? (
        <div hidden={!authenticated}>
          <PanelShell
            subtitle={SUBTITLE}
            items={NAV_ITEMS}
            active={view}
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
            <div hidden={view === "upload" || view === "compare"}>
              {authenticated ? (
                <OfficeApp view={view} clientId={clientId} onClient={(id) => go({ view, clientId: id })} onExpired={expire} />
              ) : null}
            </div>
            {/* Bölüm değişince okunan fişler ve karşılaştırma sonucu silinmez. */}
            <div hidden={view !== "upload"}>{demo ? <DemoClosed title="Fatura yükle" description="Fiş ve fatura fotoğraflarını yüklersiniz, bilgiler okunur ve GİB Excel’i hazırlanır." /> : <InvoiceUpload onFail={failInvoice} />}</div>
            <div hidden={view !== "compare"}>{demo ? <DemoClosed title="Excel karşılaştır" description="İki Excel dosyasını yüklersiniz, faturalar arasındaki farklar bulunur." /> : <InvoiceCompare onFail={failInvoice} />}</div>
          </PanelShell>
        </div>
      ) : null}
    </>
  );
}
