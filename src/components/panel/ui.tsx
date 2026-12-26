"use client";

/**
 * Panellerin (/admin, /masraf ve /yonetim) ortak tasarım seti. Yeni bir panel ekranı yazarken
 * renk, köşe ve boşlukları elle vermek yerine buradaki bileşenleri kullanın.
 */
import { animate, AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import type { IconType } from "react-icons";
import { FiAlertCircle, FiCheckCircle, FiChevronDown, FiEye, FiEyeOff, FiInfo, FiX } from "react-icons/fi";

const SPRING = { type: "spring", stiffness: 380, damping: 32 } as const;

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z" />
    </svg>
  );
}

const BUTTON_VARIANTS = {
  primary: "bg-[#21579f] text-white shadow-md shadow-[#21579f]/20 hover:bg-[#1a4785] hover:shadow-lg hover:shadow-[#21579f]/30",
  outline: "border border-[#21579f] bg-white text-[#21579f] hover:bg-[#21579f]/5",
  neutral: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
  danger: "bg-red-600 text-white shadow-md shadow-red-600/20 hover:bg-red-700",
};

type ButtonVariant = keyof typeof BUTTON_VARIANTS;

/** Düğme gibi görünen bağlantılar da aynı sınıfı kullanır. */
export function buttonClass(variant: ButtonVariant = "primary") {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition duration-200 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.96] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]}`;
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
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition duration-200 hover:scale-110 active:scale-90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#21579f]/25 ${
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

type FieldProps = {
  label: string;
  optional?: boolean;
  hint?: string;
  icon?: IconType;
  /** Değeri artınca alan kısa süre parlar (ör. fişten otomatik dolduğunda). */
  flash?: number;
};

function FieldFrame({
  id,
  label,
  optional,
  hint,
  icon: Icon,
  flash = 0,
  children,
}: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-sm font-medium text-slate-700">
        {label}
        {optional ? <span className="text-xs font-normal text-slate-500">İsteğe bağlı</span> : null}
      </label>
      <div className="group relative mt-1.5">
        {Icon ? (
          <Icon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 transition-colors duration-200 group-focus-within:text-[#21579f]" aria-hidden />
        ) : null}
        {children}
        {flash ? (
          <motion.span
            key={flash}
            aria-hidden
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 1.4, ease: "easeOut" }}
            className="pointer-events-none absolute inset-0 rounded-xl bg-emerald-400/20 ring-2 ring-emerald-500"
          />
        ) : null}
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
  flash,
  suffix,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & FieldProps & { suffix?: string }) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} optional={optional} hint={hint} icon={icon} flash={flash}>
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
        <motion.span key={String(visible)} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING}>
          <Icon className="h-5 w-5" aria-hidden />
        </motion.span>
      </button>
    </FieldFrame>
  );
}

export function TextAreaField({
  label,
  optional,
  hint,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & Omit<FieldProps, "icon" | "flash">) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} optional={optional} hint={hint}>
      <textarea
        id={id}
        rows={3}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`${CONTROL} h-auto resize-y px-4 py-3`}
        {...props}
      />
    </FieldFrame>
  );
}

/** Açık / kapalı seçimi; satırın tamamına dokunulabilir. */
export function SwitchField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition-colors duration-200 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform after:duration-200 peer-checked:bg-[#21579f] peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-[#21579f]/25"
      />
    </label>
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
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      role={tone === "err" ? "alert" : "status"}
      className={`flex gap-2.5 rounded-2xl px-4 py-3 text-sm ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </motion.div>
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

/** Değer değişince eski sayıdan yenisine sayarak geçer. */
export function AnimatedNumber({ value, format }: { value: number; format: (value: number) => string }) {
  const reduced = useReducedMotion();
  const shown = useRef(0);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const controls = animate(shown.current, value, {
      duration: reduced ? 0 : 0.8,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (next) => {
        shown.current = next;
        setCurrent(next);
      },
      onComplete: () => setCurrent(value),
    });
    return () => controls.stop();
  }, [value, reduced]);

  return (
    <>
      <span aria-hidden>{format(Math.round(current))}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

export function StatTile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** Sayfanın ana rakamı: büyük tutar ve altında ne kadarının karşılandığını gösteren çubuk. */
export function BalanceCard({
  label,
  value,
  ratio,
  caption,
}: {
  label: string;
  value: React.ReactNode;
  /** 0 ile 1 arası. */
  ratio: number;
  caption: string;
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-[#0f2a4d] p-5 text-white shadow-xl shadow-[#0f2a4d]/20 sm:p-7">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border-[28px] border-white/5" />
      <div className="pointer-events-none absolute -bottom-28 right-24 h-56 w-56 rounded-full border-[28px] border-white/5" />
      <div className="relative">
        <p className="text-sm text-white/75">{label}</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{value}</p>
        <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/15">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: Math.min(1, Math.max(0, ratio)) }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
            className="h-full origin-left rounded-full bg-emerald-400"
          />
        </div>
        <p className="mt-2.5 text-sm text-white/75">{caption}</p>
      </div>
    </section>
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
      <motion.span
        initial={{ scale: 0.4, rotate: -12, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.1 }}
        className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#21579f]/10 text-[#21579f]"
      >
        <Icon className="h-7 w-7" aria-hidden />
      </motion.span>
      <h2 className="mt-4 text-lg font-medium">{title}</h2>
      {description ? <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/** İşlem bitince kısa süre görünen bildirim. */
export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    if (!message) {
      return;
    }
    const timer = setTimeout(onDone, 3200);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center print:hidden">
      <AnimatePresence>
        {message ? (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95, transition: { duration: 0.18 } }}
            transition={SPRING}
            className="flex items-center gap-3 rounded-2xl bg-[#102033] py-3 pl-3 pr-5 text-sm font-medium text-white shadow-2xl"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <motion.path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 0.18, duration: 0.3 }}
                />
              </svg>
            </span>
            {message}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/**
 * Masaüstünde ortada yaylanarak, telefonda alttan kayarak açılır.
 * Kapanış animasyonu için AnimatePresence içinde kullanın.
 */
export function Modal({
  title,
  description,
  wide = false,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const open = useIsPresent();
  const [sheet] = useState(() => window.matchMedia("(max-width: 639px)").matches);
  const hidden = sheet ? { y: "100%" } : { opacity: 0, scale: 0.92, y: 28 };

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Telefonda klavye pencereyle birlikte fırlamasın; masaüstünde ilk alana yazılabilsin.
    if (!sheet) {
      dialog?.querySelector<HTMLElement>("input:not([type=file]), select")?.focus({ preventScroll: true });
    }
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      dialog?.close();
    };
  }, [sheet]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-clip bg-transparent p-0 text-[#102033] backdrop:bg-transparent"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="absolute inset-0 bg-[#0f2a4d]/60 backdrop-blur-sm"
      />
      {/* Kapanırken içerik tekrar tıklanamaz. */}
      <div inert={!open} className="relative flex h-full items-end justify-center sm:items-center sm:p-6">
        <motion.div
          initial={hidden}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ ...hidden, transition: { duration: 0.2, ease: "easeIn" } }}
          // Alttan açılan pencere yaylanırsa altında boşluk görünür.
          transition={sheet ? { duration: 0.42, ease: [0.32, 0.72, 0, 1] } : SPRING}
          className={`max-h-[92dvh] w-full overflow-y-auto [scrollbar-width:thin] overscroll-contain rounded-t-3xl bg-white shadow-2xl sm:max-h-full sm:rounded-3xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
            <div>
              <h2 id={id} className="text-lg font-semibold">{title}</h2>
              {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
            </div>
            <IconButton icon={FiX} label="Kapat" onClick={onClose} />
          </div>
          <div className="px-5 py-5 sm:px-6">{children}</div>
        </motion.div>
      </div>
    </dialog>
  );
}
