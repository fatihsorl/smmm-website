"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { PiArrowRight, PiCaretDown } from "react-icons/pi";
import Collapse from "@/components/Collapse";
import { services } from "@/data/services";
import { withFromHome } from "@/lib/navigation";

/**
 * Bilgisayarda solda hizmet adları, sağda üzerine gelinen hizmetin fotoğrafı ve
 * açıklaması; telefonda aynı içerik açılır liste olur.
 */
export default function ServicesSection() {
  const t = useTranslations("home");
  const tServices = useTranslations("serviceCatalog");
  const locale = useLocale();
  const [active, setActive] = useState(0);
  // Telefonda birden fazla başlık açık kalabilir; böylece dokunulan satır yerinden oynamaz
  const [open, setOpen] = useState<string[]>([services[0].slug]);
  const current = services[active];
  const toggle = (slug: string) =>
    setOpen((slugs) =>
      slugs.includes(slug)
        ? slugs.filter((item) => item !== slug)
        : [...slugs, slug],
    );
  const hrefOf = (slug: string) => withFromHome(`/${locale}/hizmetler/${slug}`);
  const linkClass =
    "inline-flex items-center gap-2 rounded-md bg-deep px-5 py-3 font-bold text-white transition-colors hover:bg-[#173e72]";

  return (
    <section id="hizmetler" className="home-section home-fade-in">
      <div className="home-container">
        <h2 className="home-title">{tServices("title")}</h2>

        <div className="mt-9 hidden grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-14 lg:grid">
          <ul className="border-b border-slate-300">
            {services.map((service, index) => {
              const isActive = service === current;
              return (
                <li key={service.slug} className="border-t border-slate-300">
                  <Link
                    href={hrefOf(service.slug)}
                    onMouseEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    className={`flex items-center justify-between gap-4 py-[1.05rem] text-[1.35rem] leading-tight tracking-tight transition-[padding,color] duration-300 ${
                      isActive
                        ? "pl-4 font-bold text-ink"
                        : "font-medium text-slate-600"
                    }`}
                  >
                    {tServices(`items.${service.slug}.title`)}
                    <PiArrowRight aria-hidden className="h-6 w-6 shrink-0" />
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col">
            <div className="relative min-h-[22rem] flex-1 overflow-hidden rounded-lg bg-slate-200">
              {services.map((service) => (
                <Image
                  key={service.slug}
                  src={service.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 680px, 1px"
                  className={`object-cover transition-[opacity,scale] duration-700 ease-out ${
                    service === current
                      ? "scale-100 opacity-100"
                      : "scale-105 opacity-0"
                  }`}
                />
              ))}
            </div>
            <div className="mt-6 flex min-h-[5.25rem] items-start justify-between gap-8">
              <div className="grid max-w-[27rem]">
                {services.map((service) => (
                  <p
                    key={service.slug}
                    aria-hidden={service !== current}
                    className={`col-start-1 row-start-1 text-lg leading-relaxed text-slate-700 transition-[opacity,translate] ease-out ${
                      service === current
                        ? "translate-y-0 opacity-100 delay-150 duration-400"
                        : "translate-y-2 opacity-0 duration-150"
                    }`}
                  >
                    {tServices(`items.${service.slug}.description`)}
                  </p>
                ))}
              </div>
              <Link
                href={hrefOf(current.slug)}
                className={`${linkClass} shrink-0`}
              >
                {t("serviceLink")}
              </Link>
            </div>
          </div>
        </div>

        <ul className="mt-6 border-b border-slate-300 lg:hidden">
          {services.map((service) => {
            const isOpen = open.includes(service.slug);
            return (
              <li key={service.slug} className="border-t border-slate-300">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`service-${service.slug}`}
                    onClick={() => toggle(service.slug)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left text-lg font-bold leading-tight text-ink"
                  >
                    {tServices(`items.${service.slug}.title`)}
                    <PiCaretDown
                      aria-hidden
                      className={`h-5 w-5 shrink-0 transition-transform duration-500 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </h3>
                <Collapse id={`service-${service.slug}`} open={isOpen}>
                  <div className="pb-6">
                    <div className="relative h-48 overflow-hidden rounded-lg bg-slate-200 sm:h-72">
                      <Image
                        src={service.image}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 1px, 100vw"
                        className="object-cover"
                      />
                    </div>
                    <p className="my-4 leading-relaxed text-slate-700">
                      {tServices(`items.${service.slug}.description`)}
                    </p>
                    <Link href={hrefOf(service.slug)} className={linkClass}>
                      {t("serviceLink")}
                    </Link>
                  </div>
                </Collapse>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
