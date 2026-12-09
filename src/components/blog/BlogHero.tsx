import Link from "next/link";

type BlogHeroProps = {
  backHref: string;
  backLabel: string;
  eyebrow?: string;
  title: string;
  children?: React.ReactNode;
};

export default function BlogHero({
  backHref,
  backLabel,
  eyebrow,
  title,
  children,
}: BlogHeroProps) {
  return (
    <section className="relative overflow-hidden bg-[linear-gradient(135deg,#0b1f3f_0%,#173f78_55%,#21579f_100%)] pt-28 md:pt-36">
      <div
        aria-hidden
        className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl"
      />
      <div className="container relative z-10 pb-10 text-white md:pb-14">
        <div className="max-w-3xl">
          <Link
            href={backHref}
            className="group mb-4 inline-flex items-center gap-2 text-sm font-bold text-sky-200 transition-all hover:gap-3 hover:text-white"
          >
            <svg
              aria-hidden="true"
              className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-1"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.4}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
              />
            </svg>
            <span className="text-[12px] underline decoration-sky-200/60 underline-offset-4 md:text-sm">
              {backLabel}
            </span>
          </Link>
          {eyebrow ? (
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-sky-200">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-2xl font-bold leading-tight tracking-tight md:text-4xl">
            {title}
          </h1>
          {children}
        </div>
      </div>
    </section>
  );
}
