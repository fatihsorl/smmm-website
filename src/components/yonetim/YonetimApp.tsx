"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { FiArchive, FiCheckSquare, FiCreditCard, FiFileText, FiKey, FiLock, FiMail, FiUsers } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import { LoginScreen, PanelLoading, PanelShell } from "@/components/panel/PanelShell";
import { PasswordField } from "@/components/panel/ui";
import OfficeApp, { type OfficeView } from "@/components/yonetim/OfficeApp";
import { hasSession, login, logout } from "@/components/yonetim/store";

const SUBTITLE = "Beyanname takip paneli";

const NAV_ITEMS = [
  { key: "board" as const, label: "Beyannameler", icon: FiCheckSquare },
  { key: "clients" as const, label: "Mükellefler", icon: FiUsers },
  { key: "receipts" as const, label: "E-SMM", icon: FiFileText },
  { key: "cari" as const, label: "Cari Hesap", icon: FiCreditCard },
  { key: "mail" as const, label: "Hatırlatma mailleri", icon: FiMail },
  { key: "vault" as const, label: "Şifreler", icon: FiKey },
  { key: "archive" as const, label: "Geçmiş aylar", icon: FiArchive },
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

export default function YonetimApp() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<OfficeView>("board");
  const [clientId, setClientId] = useState<string | null>(null);

  useEffect(() => {
    hasSession().then(setAuthenticated, (cause) => {
      setNotice(messageOf(cause));
      setAuthenticated(false);
    });
  }, []);

  const leave = useCallback((message: string) => {
    setNotice(message);
    setClientId(null);
    setView("board");
    setAuthenticated(false);
  }, []);
  const expire = useCallback(() => leave("Oturum süresi doldu, tekrar giriş yapın."), [leave]);

  if (authenticated === null) {
    return <PanelLoading />;
  }
  if (!authenticated) {
    return <Login notice={notice} onDone={() => setAuthenticated(true)} />;
  }
  return (
    <PanelShell
      subtitle={SUBTITLE}
      items={NAV_ITEMS}
      active={view}
      // Menüler aynı veriyi kullanır; geçişte yeniden yüklenmesin.
      pageKey="office"
      rail
      onSelect={(next) => {
        setClientId(null);
        setView(next);
      }}
      onLogout={() => void logout().then(() => leave(""), (cause) => leave(messageOf(cause)))}
    >
      <OfficeApp
        view={view}
        clientId={clientId}
        onClient={(id) => {
          setClientId(id);
          window.scrollTo({ top: 0 });
        }}
        onExpired={expire}
      />
    </PanelShell>
  );
}
