"use client";

import type { IconType } from "react-icons";
import { FiLogOut } from "react-icons/fi";
import { Alert, Button, Spinner } from "@/components/panel/ui";

function BrandMark({ subtitle, light = false }: { subtitle: string; light?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" className="h-10 w-auto" />
      <div>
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
  steps,
  formDescription,
  error,
  busy,
  disabled = false,
  footer,
  onSubmit,
  children,
}: {
  subtitle: string;
  eyebrow: string;
  title: string;
  description: string;
  steps: string[];
  formDescription: string;
  error: string;
  busy: boolean;
  disabled?: boolean;
  footer?: string;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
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
          <ol className="mt-10 space-y-4 text-sm text-white/85">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs">
                  {index + 1}
                </span>
                <span className="mt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </aside>

      <main className="flex min-h-screen flex-1 items-center justify-center px-4 py-12">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_20px_60px_rgba(15,42,77,0.08)] sm:p-8"
        >
          <div className="mb-6 lg:hidden">
            <BrandMark subtitle={subtitle} />
          </div>
          <h2 className="text-2xl font-semibold text-slate-900">Giriş yapın</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{formDescription}</p>
          <div className="mt-7 space-y-5">{children}</div>
          {error ? (
            <div className="mt-4">
              <Alert tone="err">{error}</Alert>
            </div>
          ) : null}
          <Button type="submit" busy={busy} disabled={disabled} className="mt-6 h-12 w-full text-base">
            {busy ? "Giriş yapılıyor" : "Panele gir"}
          </Button>
          {footer ? <p className="mt-5 text-center text-xs text-slate-500">{footer}</p> : null}
        </form>
      </main>
    </div>
  );
}

export function PanelShell<Key extends string>({
  subtitle,
  items,
  active,
  onSelect,
  onLogout,
  children,
}: {
  subtitle: string;
  items: Array<{ key: Key; label: string; icon: IconType }>;
  active: Key;
  onSelect: (key: Key) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-screen lg:flex print:block">
      <aside className="hidden w-64 shrink-0 flex-col bg-[#0f2a4d] lg:sticky lg:top-0 lg:flex lg:h-screen print:hidden">
        <div className="px-6 py-6">
          <BrandMark subtitle={subtitle} light />
        </div>
        <nav className="flex-1 space-y-1 px-4">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-current={active === item.key ? "page" : undefined}
              onClick={() => onSelect(item.key)}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition ${
                active === item.key
                  ? "bg-white text-[#0f2a4d] shadow-lg shadow-black/10"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              <item.icon className="h-5 w-5 shrink-0" aria-hidden />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="px-4 py-6">
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            <FiLogOut className="h-5 w-5" aria-hidden />
            Çıkış
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur lg:hidden print:hidden">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3">
            <BrandMark subtitle={subtitle} />
            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Çıkış
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 [scrollbar-width:none]">
            {items.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-current={active === item.key ? "page" : undefined}
                onClick={() => onSelect(item.key)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                  active === item.key ? "bg-[#21579f] text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <item.icon className="h-4 w-4" aria-hidden />
                {item.label}
              </button>
            ))}
          </nav>
        </header>
        <main className="min-w-0 px-4 py-6 lg:px-10 lg:py-10 print:p-0">{children}</main>
      </div>
    </div>
  );
}
