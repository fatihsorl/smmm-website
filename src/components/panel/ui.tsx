"use client";

/**
 * Panellerin (/admin ve /masraf) ortak tasarım seti. Yeni bir panel ekranı yazarken
 * renk, köşe ve boşlukları elle vermek yerine buradaki bileşenleri kullanın.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { IconType } from "react-icons";
import { FiAlertCircle, FiCheckCircle, FiChevronDown, FiEye, FiEyeOff, FiInfo, FiX } from "react-icons/fi";

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z" />
    </svg>
  );
}

const BUTTON_VARIANTS = {
  primary: "bg-[#21579f] text-white shadow-md shadow-[#21579f]/20 hover:bg-[#1a4785]",
  outline: "border border-[#21579f] bg-white text-[#21579f] hover:bg-[#21579f]/5",
  neutral: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
  danger: "bg-red-600 text-white shadow-md shadow-red-600/20 hover:bg-red-700",
};

type ButtonVariant = keyof typeof BUTTON_VARIANTS;

/** Düğme gibi görünen bağlantılar da aynı sınıfı kullanır. */
export function buttonClass(variant: ButtonVariant = "primary") {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]}`;
}

export function Button({
  variant,
  icon: Icon,
  busy = false,
  className = "",
  disabled,
  children,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: IconType;
  busy?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={busy || disabled}
      className={`${buttonClass(variant)} ${className}`}
      {...props}
    >
      {busy ? <Spinner className="h-4 w-4" /> : Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  tone = "neutral",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconType;
  label: string;
  tone?: "neutral" | "danger";
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 ${
        tone === "danger" ? "hover:bg-red-50 hover:text-red-600" : "hover:bg-slate-100 hover:text-[#21579f]"
      }`}
      {...props}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden />
    </button>
  );
}

// 16px altındaki yazıda iPhone alana dokununca sayfayı yakınlaştırıyor; mobilde text-base kalmalı.
const CONTROL =
  "h-12 w-full rounded-xl border border-slate-200 bg-white text-base text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15 disabled:bg-slate-50 sm:text-sm";

type FieldProps = { label: string; optional?: boolean; hint?: string; icon?: IconType };

function FieldFrame({
  id,
  label,
  optional,
  hint,
  icon: Icon,
  children,
}: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-sm font-medium text-slate-700">
        {label}
        {optional ? <span className="text-xs font-normal text-slate-500">İsteğe bağlı</span> : null}
      </label>
      <div className="relative mt-1.5">
        {Icon ? (
          <Icon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden />
        ) : null}
        {children}
      </div>
      {hint ? <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function TextField({
  label,
  optional,
  hint,
  icon,
  suffix,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & FieldProps & { suffix?: string }) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} optional={optional} hint={hint} icon={icon}>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`${CONTROL} ${icon ? "pl-11" : "pl-4"} ${suffix ? "pr-12" : "pr-4"}`}
        {...props}
      />
      {suffix ? (
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
          {suffix}
        </span>
      ) : null}
    </FieldFrame>
  );
}

export function PasswordField({
  label,
  hint,
  icon,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & Omit<FieldProps, "optional">) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? FiEyeOff : FiEye;
  return (
    <FieldFrame id={id} label={label} hint={hint} icon={icon}>
      <input
        id={id}
        type={visible ? "text" : "password"}
        aria-describedby={hint ? `${id}-hint` : undefined}
        autoCapitalize="none"
        spellCheck={false}
        className={`${CONTROL} ${icon ? "pl-11" : "pl-4"} pr-12`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
        className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25"
      >
        <Icon className="h-5 w-5" aria-hidden />
      </button>
    </FieldFrame>
  );
}

export function SelectField({
  label,
  optional,
  hint,
  icon,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} optional={optional} hint={hint} icon={icon}>
      <select
        id={id}
        className={`${CONTROL} appearance-none truncate pr-11 ${icon ? "pl-11" : "pl-4"} ${props.value === "" ? "text-slate-400" : ""}`}
        {...props}
      >
        {children}
      </select>
      <FiChevronDown className="pointer-events-none absolute right-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500" aria-hidden />
    </FieldFrame>
  );
}

const ALERTS = {
  info: { className: "bg-sky-50 text-sky-900", icon: FiInfo },
  ok: { className: "bg-emerald-50 text-emerald-800", icon: FiCheckCircle },
  warn: { className: "bg-amber-50 text-amber-900", icon: FiAlertCircle },
  err: { className: "bg-red-50 text-red-700", icon: FiAlertCircle },
};

export function Alert({ tone, children }: { tone: keyof typeof ALERTS; children: React.ReactNode }) {
  const { className, icon: Icon } = ALERTS[tone];
  return (
    <div role={tone === "err" ? "alert" : "status"} className={`flex gap-2.5 rounded-2xl px-4 py-3 text-sm ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2 sm:shrink-0">{actions}</div> : null}
    </div>
  );
}

export function StatTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border px-4 py-3 shadow-sm ${
        highlight ? "border-[#0f2a4d] bg-[#0f2a4d] text-white" : "border-slate-200 bg-white"
      }`}
    >
      <p className={`text-xs ${highlight ? "text-white/75" : "text-slate-500"}`}>{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <section className={`rounded-3xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</section>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: IconType;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#21579f]/10 text-[#21579f]">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-medium">{title}</h2>
      {description ? <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/** Masaüstünde ortada, telefonda alttan açılan pencere. */
export function Modal({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-0 text-[#102033] shadow-2xl backdrop:bg-[#0f2a4d]/55 backdrop:backdrop-blur-sm sm:m-auto sm:max-w-lg sm:rounded-3xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
        <div>
          <h2 id={id} className="text-lg font-semibold">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
        </div>
        <IconButton icon={FiX} label="Kapat" onClick={onClose} />
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </dialog>
  );
}
