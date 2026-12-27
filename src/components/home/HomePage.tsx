import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import ReferenceLogoItem from "@/components/ReferenceLogoItem";
import ServicesSection from "@/components/home/ServicesSection";
import TopicHero from "@/components/home/TopicHero";
import {
  OFFICE_ADDRESS,
  WHATSAPP_URL,
  getOfficeMapEmbedUrl,
  getOfficeMapLink,
} from "@/data/contact";
import { expertiseSectors } from "@/data/expertise";
import { heroReferenceLogos } from "@/data/references";
import { withFromHome } from "@/lib/navigation";

type HomePageProps = {
  /** Sunucuda hazırlanan bölümler (yalnızca Türkçe). */
  panel?: ReactNode;
  taxDates?: ReactNode;
  latestPosts?: ReactNode;
};

export default function HomePage({ panel, taxDates, latestPosts }: HomePageProps) {
  const t = useTranslations("home");
  const tContact = useTranslations("contact");
  const tAbout = useTranslations("about");
  const tExpertise = useTranslations("expertise");
  const locale = useLocale();

  return (
    <>
      <TopicHero />

      <div className="home-gutter bg-white py-4 md:py-5">
        <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_5%,#000_95%,transparent)]">
          <div className="logo-marquee-track flex w-max items-center gap-1">
            {[...heroReferenceLogos, ...heroReferenceLogos].map(
              (logo, index) => (
                <ReferenceLogoItem
                  key={`${logo.src}-${index}`}
                  logo={logo}
                  width={140}
                  height={60}
                  eager
                  wrapperClassName="flex h-12 w-32 shrink-0 items-center justify-center md:h-14 md:w-36"
                  imageClassName="max-h-full w-auto max-w-[6.5rem] object-contain"
                />
              ),
            )}
          </div>
        </div>
      </div>

      <ServicesSection />

      <section id="hakkimizda" className="bg-soft">
        <div className="home-container">
          <div className="grid overflow-hidden rounded-lg bg-white text-ink md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="relative aspect-square md:aspect-auto md:min-h-[30rem]">
              <Image
                src="/home/sukru-soral.webp"
                alt="Şükrü Soral"
                fill
                unoptimized
                className="object-cover object-[45%_20%]"
              />
              <span
                aria-hidden
                className="absolute inset-0 bg-[linear-gradient(0deg,#ffffff_0%,#ffffff00_22%)] md:bg-[linear-gradient(270deg,#ffffff_0%,#ffffff00_28%)]"
              />
            </div>
            <div className="flex flex-col justify-center px-5 pb-9 pt-2 md:py-12 md:pl-8 md:pr-10 lg:pr-20">
              <h2 className="text-3xl font-bold tracking-tight lg:text-[2.6rem]">
                Şükrü Soral
              </h2>
              <p className="mt-2 text-lg font-semibold text-deep">
                {tAbout("role")}
              </p>
              <div className="mt-6 space-y-4 leading-relaxed text-slate-700 lg:text-lg lg:leading-relaxed">
                <p>{tAbout("p1")}</p>
                <p>{tAbout("p2")}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="uzmanlik" className="home-section home-fade-through">
        <div className="home-container">
          <h2 className="home-title">{t("sectorsTitle")}</h2>
          <ul className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
            {expertiseSectors.map((sector) => (
              <li key={sector.slug}>
                <Link
                  href={withFromHome(`/${locale}/uzmanlik/${sector.slug}`)}
                  className="group block"
                >
                  <span className="relative block aspect-[3/2] overflow-hidden bg-[#dbe7f5]">
                    <Image
                      src={sector.image}
                      alt=""
                      fill
                      sizes="(min-width: 768px) 380px, 100vw"
                      className="object-cover"
                    />
                  </span>
                  <h3 className="mt-5 text-xl font-bold tracking-tight text-ink underline-offset-4 group-hover:underline">
                    {tExpertise(`${sector.translationKey}.homeTitle`)}
                  </h3>
                  <p className="mt-2 leading-relaxed text-slate-600">
                    {tExpertise(`${sector.translationKey}.homeDescription`)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {panel}

      {taxDates}

      {latestPosts}

      <section
        id="iletisim"
        className="relative overflow-hidden bg-soft lg:h-[46rem]"
      >
        <div className="home-container relative z-10 pb-10 lg:pointer-events-none lg:flex lg:h-full lg:items-center lg:pb-0 lg:pt-16">
          <div className="lg:pointer-events-auto lg:w-[29rem] lg:rounded-lg lg:bg-white lg:p-9 lg:shadow-[0_12px_40px_#16191d38]">
            <h2 className="home-title">{t("contactTitle")}</h2>
            <dl className="mt-5 text-ink">
              {[
                [
                  tContact("addressLabel"),
                  <a
                    key="a"
                    href={getOfficeMapLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline-offset-4 hover:underline"
                  >
                    {OFFICE_ADDRESS}
                  </a>,
                ],
                [
                  tContact("phoneLabel"),
                  <a
                    key="p"
                    href="tel:+905330318228"
                    className="underline-offset-4 hover:underline"
                  >
                    +90 (533) 031 82 28
                  </a>,
                ],
                [
                  tContact("emailLabel"),
                  <a
                    key="e"
                    href="mailto:info@soraldanismanlik.com"
                    className="underline-offset-4 hover:underline"
                  >
                    info@soraldanismanlik.com
                  </a>,
                ],
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className="border-t border-slate-200 py-3.5"
                >
                  <dt className="text-sm text-slate-600">{label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold leading-snug">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 grid grid-cols-2 gap-3 text-center font-bold text-white">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center rounded-md bg-[#0f7a43] px-3 py-3.5 transition-colors hover:bg-[#0b6035]"
              >
                {t("whatsapp")}
              </a>
              <Link
                href={`/${locale}/iletisim`}
                className="flex items-center justify-center rounded-md bg-deep px-3 py-3.5 transition-colors hover:bg-[#173e72]"
              >
                {t("contactForm")}
              </Link>
            </div>
          </div>
        </div>
        <div className="relative h-96 lg:absolute lg:inset-0 lg:h-full">
          <iframe
            title={`${tContact("mapTitle")} - ${OFFICE_ADDRESS}`}
            src={getOfficeMapEmbedUrl(locale)}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
            className="h-full w-full border-0"
          />
          {/* Harita üstteki bölümün renginden yumuşakça belirsin */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[linear-gradient(var(--color-soft),transparent)] lg:h-56"
          />
        </div>
      </section>
    </>
  );
}
