"use client";

import { motion } from "framer-motion";
import { Fragment, useState } from "react";
import type { IconType } from "react-icons";
import { FiChevronDown, FiFolder, FiLogOut } from "react-icons/fi";
import ReceiptScene from "@/components/panel/ReceiptScene";
import { Alert, Button, Spinner } from "@/components/panel/ui";

/** Dar menüde yazılar yalnızca menü açılınca görünür. */
const RAIL_TEXT = "whitespace-nowrap opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 group-has-[:focus-visible]/rail:opacity-100";

function BrandMark({ logo = "/logo.png", subtitle, light = false, rail = false }: { logo?: string; subtitle: string; light?: boolean; rail?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" className="h-10 w-auto shrink-0 rounded-xl bg-white p-1" />
      <div className={rail ? RAIL_TEXT : undefined}>
        <p className={`text-sm font-semibold tracking-wide ${light ? "text-white" : "text-[#21579f]"}`}>
          Soral Danışmanlık
        </p>
        <p className={`text-xs ${light ? "text-white/70" : "text-slate-500"}`}>{subtitle}</p>
      </div>
    </div>
  );
}

export function PanelLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0f2a4d] text-white">
      <Spinner className="h-8 w-8" />
      <p className="text-sm text-white/80">Panel hazırlanıyor...</p>
    </div>
  );
}

export function LoginScreen({
  subtitle,
  eyebrow,
  title,
  description,
  formDescription,
  error,
  busy,
  disabled = false,
  footer,
  scene = <ReceiptScene />,
  onSubmit,
  children,
}: {
  subtitle: string;
  eyebrow: string;
  title: string;
  description: string;
  formDescription: string;
  error: string;
  busy: boolean;
  disabled?: boolean;
  footer?: string;
  /** Geniş ekranda sol tarafta duran canlandırma. */
  scene?: React.ReactNode;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-[#0f2a4d]">
      <aside className="relative hidden h-screen w-1/2 overflow-hidden bg-[#0f2a4d] px-12 py-10 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#21579f]/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-10 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative shrink-0">
          <BrandMark subtitle={subtitle} light />
        </div>
        <div className="relative flex max-w-md flex-1 flex-col justify-center">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-sky-200">{eyebrow}</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight">{title}</h1>
          <p className="mt-4 text-base leading-relaxed text-white/75">{description}</p>
          {scene}
        </div>
      </aside>

      <main className="flex min-h-dvh flex-1 flex-col lg:items-center lg:justify-center lg:bg-[#f6f9ff] lg:px-4 lg:py-12">
        <div className="px-6 pb-8 pt-10 lg:hidden">
          <BrandMark subtitle={subtitle} light />
          <p className="mt-8 text-2xl font-semibold leading-tight text-white">{title}</p>
        </div>
        <motion.form
          initial={{ opacity: 0, y: 48 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 24 }}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className="w-full flex-1 rounded-t-3xl bg-white px-6 pb-10 pt-8 sm:px-8 lg:max-w-md lg:flex-none lg:rounded-3xl lg:border lg:border-slate-200/80 lg:p-8 lg:shadow-[0_20px_60px_rgba(15,42,77,0.08)]"
        >
          <h2 className="text-2xl font-semibold text-slate-900">Giriş yapın</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{formDescription}</p>
          <div className="mt-7 space-y-5">{children}</div>
          {error ? (
            <motion.div className="mt-4" animate={{ x: [0, -8, 8, -5, 5, 0] }} transition={{ duration: 0.4 }}>
              <Alert tone="err">{error}</Alert>
            </motion.div>
          ) : null}
          <Button type="submit" busy={busy} disabled={disabled} className="mt-6 h-12 w-full text-base">
            {busy ? "Giriş yapılıyor" : "Panele gir"}
          </Button>
          {footer ? <p className="mt-5 text-center text-xs text-slate-500">{footer}</p> : null}
        </motion.form>
      </main>
    </div>
  );
}

export function PanelShell<Key extends string>({
  logo,
  subtitle,
  items,
  active,
  pageKey = active,
  rail = false,
  onSelect,
  onLogout,
  children,
}: {
  /** Verilmezse sitenin logosu. */
  logo?: string;
  subtitle: string;
  /** bottom: geniş ekranda menünün en altında, Çıkış'ın üstünde durur; bunlar listenin sonunda olmalı. */
  items: Array<{ key: Key; label: string; icon: IconType; bottom?: boolean;
    /** Aynı başlığı taşıyan ardışık bölümler, dokununca açılan bu başlığın altında durur. */
    group?: string }>;
  active: Key;
  /** Değişince sayfa yumuşakça yenilenir; verilmezse menü seçimi kullanılır. */
  pageKey?: string;
  /** Menü yalnızca simge olarak durur, üzerine gelince açılır; tablolara yer kalır. Kısa ekranda satırlar daralır ki hepsi sığsın. */
  rail?: boolean;
  onSelect: (key: Key) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const current = items.find((item) => item.key === active)?.group;
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  // Bulunulan bölüm başlığın altındaysa kendiliğinden açık durur.
  const isOpen = (group: string) => toggled[group] ?? group === current;
  const toggle = (group: string) => setToggled((value) => ({ ...value, [group]: !isOpen(group) }));
  return (
    <div className="relative min-h-screen lg:flex print:block">
      {rail ? <div className="hidden w-[72px] shrink-0 lg:block print:hidden" aria-hidden /> : null}
      <aside
        className={`hidden shrink-0 flex-col bg-[#0f2a4d] lg:flex lg:h-screen print:hidden ${
          rail
            ? "group/rail fixed inset-y-0 left-0 z-40 w-[72px] overflow-hidden transition-[width] duration-200 hover:w-64 hover:shadow-2xl has-[:focus-visible]:w-64"
            : "w-64 lg:sticky lg:top-0"
        }`}
      >
        <div className={rail ? "px-4 py-4" : "px-6 py-6"}>
          <BrandMark logo={logo} subtitle={subtitle} light rail={rail} />
        </div>
        <nav className={`flex flex-1 flex-col ${rail ? "min-h-0 space-y-0.5 overflow-y-auto overflow-x-hidden px-3 [scrollbar-width:none]" : "space-y-1 px-4"}`}>
          {items.map((item, index) => {
            const start = item.bottom && !items[index - 1]?.bottom;
            const { group } = item;
            return (
              <Fragment key={item.key}>
                {group && group !== items[index - 1]?.group ? (
                  <button
                    type="button"
                    aria-expanded={isOpen(group)}
                    onClick={() => toggle(group)}
                    className={`flex w-full items-center gap-3 rounded-xl ${rail ? "h-10 min-h-6 shrink px-3.5" : "shrink-0 px-4 py-3"} text-left text-sm font-medium text-white/70 transition-colors duration-200 hover:bg-white/10 hover:text-white`}
                  >
                    <FiFolder className="h-5 w-5 shrink-0" aria-hidden />
                    <span className={`flex-1 ${rail ? RAIL_TEXT : ""}`}>{group}</span>
                    <FiChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen(group) ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                ) : null}
                {group && !isOpen(group) ? null : (
                <button
                  type="button"
                  aria-current={active === item.key ? "page" : undefined}
                  onClick={() => onSelect(item.key)}
                  className={`relative flex w-full ${rail ? "h-10 min-h-6 shrink" : "shrink-0"} ${start ? "mt-auto" : ""} items-center gap-3 rounded-xl ${rail ? "pr-3.5" : "py-3 pr-4"} ${!group ? (rail ? "pl-3.5" : "pl-4") : rail ? "pl-3.5 transition-[padding] group-hover/rail:pl-8 group-has-[:focus-visible]/rail:pl-8" : "pl-8"} text-left text-sm font-medium duration-200 ${group ? "" : "transition-colors"} ${
                    active === item.key
                      ? "text-[#0f2a4d]"
                      : "text-white/70 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {active === item.key ? (
                    <motion.span
                      layoutId="panel-nav-side"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-white shadow-lg shadow-black/10"
                    />
                  ) : null}
                  <item.icon className="relative h-5 w-5 shrink-0" aria-hidden />
                  <span className={`relative ${rail ? RAIL_TEXT : ""}`}>{item.label}</span>
                </button>
                )}
              </Fragment>
            );
          })}
        </nav>
        <div className={rail ? "px-3 py-3" : "px-4 py-6"}>
          <button
            type="button"
            onClick={onLogout}
            className={`flex w-full items-center gap-3 rounded-xl border border-white/15 py-2.5 ${rail ? "px-[13px]" : "px-4"} text-sm font-medium text-white/70 transition hover:bg-white/10 hover:text-white`}
          >
            <FiLogOut className="h-5 w-5 shrink-0" aria-hidden />
            <span className={rail ? RAIL_TEXT : undefined}>Çıkış</span>
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur lg:hidden print:hidden">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3">
            <BrandMark logo={logo} subtitle={subtitle} />
            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Çıkış
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 [scrollbar-width:none]">
            {items.map((item, index) => {
              const { group } = item;
              return (
                <Fragment key={item.key}>
                  {group && group !== items[index - 1]?.group ? (
                    <button
                      type="button"
                      aria-expanded={isOpen(group)}
                      // Açılan bölümler sağda kalıp gözden kaçmasın.
                      onClick={(event) => { const button = event.currentTarget; toggle(group); requestAnimationFrame(() => button.scrollIntoView({ inline: "start", block: "nearest", behavior: "smooth" })); }}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
                    >
                      <FiFolder className="h-4 w-4" aria-hidden />{group}
                      <FiChevronDown className={`h-4 w-4 transition-transform ${isOpen(group) ? "-rotate-90" : ""}`} aria-hidden />
                    </button>
                  ) : null}
                  {group && !isOpen(group) ? null : (
                  <button
                    type="button"
                    aria-current={active === item.key ? "page" : undefined}
                    onClick={() => onSelect(item.key)}
                    className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-200 ${
                      active === item.key ? "text-white" : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {active === item.key ? (
                      <motion.span
                        layoutId="panel-nav-top"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-[#21579f]"
                      />
                    ) : null}
                    <item.icon className="relative h-4 w-4" aria-hidden />
                    <span className="relative">{item.label}</span>
                  </button>
                  )}
                </Fragment>
              );
            })}
          </nav>
        </header>
        <main className={`min-w-0 px-4 py-6 print:p-0 ${rail ? "lg:px-6" : "lg:px-10 lg:py-10"}`}>
          <motion.div
            key={pageKey}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
