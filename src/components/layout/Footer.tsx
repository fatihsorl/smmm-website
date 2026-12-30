import Image from "next/image";
import Link from "next/link";
import { Unbounded } from "next/font/google";
import { useLocale, useTranslations } from "next-intl";
import {
  PiEnvelopeSimple,
  PiInstagramLogo,
  PiLinkedinLogo,
  PiMapPin,
  PiPhone,
  PiWhatsappLogo,
} from "react-icons/pi";
import { INSTAGRAM_URL, LINKEDIN_URL, WHATSAPP_URL, getOfficeMapLink } from "@/data/contact";
import { expertiseSectors } from "@/data/expertise";
import { services } from "@/data/services";

/** Yalnızca en alttaki büyük marka yazısında kullanılır. */
const wordmarkFont = Unbounded({
  subsets: ["latin"],
  weight: "600",
  preload: false,
});

const linkClass = "text-slate-700 transition-colors hover:text-deep";
const buttonClass =
  "inline-flex items-center gap-2 rounded-md px-4 py-3 font-bold transition-colors";

export default function Footer() {
  const t = useTranslations("footer");
  const tHome = useTranslations("home");
  const tNav = useTranslations("navigation");
  const tExpertise = useTranslations("expertise");
  const tServices = useTranslations("serviceCatalog");
  const locale = useLocale();

  const menu = [
    { href: `/${locale}`, label: tNav("home") },
    { href: `/${locale}/#hizmetler`, label: tNav("services") },
    { href: `/${locale}/#uzmanlik`, label: tNav("expertise") },
    { href: `/${locale}/blog`, label: tNav("blog") },
    { href: `/${locale}/iletisim`, label: tNav("contact") },
  ];
  const contacts = [
    { href: "tel:+905330318228", label: "+90 (533) 031 82 28", Icon: PiPhone },
    {
      href: "mailto:info@soraldanismanlik.com",
      label: "info@soraldanismanlik.com",
      Icon: PiEnvelopeSimple,
    },
    { href: getOfficeMapLink(), label: t("address"), Icon: PiMapPin },
  ];

  return (
    <footer className="w-full bg-soft text-ink">
      <div className="home-gutter">
        <div className="flex flex-col gap-7 py-10 lg:flex-row lg:items-center lg:justify-between lg:py-12">
          <Link href={`/${locale}`} className="flex items-center gap-4">
            <span className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white">
              <Image
                src="/logo.png"
                alt=""
                width={64}
                height={64}
                className="h-full w-full object-cover"
              />
            </span>
            <span>
              <span className="block text-2xl font-bold tracking-tight lg:text-[1.75rem]">
                {t("companyName")}
              </span>
              <span className="mt-0.5 block text-slate-700">
                {t("description")}
              </span>
            </span>
          </Link>
          <div className="flex flex-wrap gap-3">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`${buttonClass} bg-[#0f7a43] text-white hover:bg-[#0b6035]`}
            >
              <PiWhatsappLogo aria-hidden className="h-6 w-6" />
              {tHome("whatsapp")}
            </a>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`${buttonClass} bg-white text-ink hover:text-deep`}
            >
              <PiInstagramLogo aria-hidden className="h-6 w-6" />
              Instagram
            </a>
            <a
              href={LINKEDIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`${buttonClass} bg-white text-ink hover:text-deep`}
            >
              <PiLinkedinLogo aria-hidden className="h-6 w-6" />
              LinkedIn
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 border-t border-deep/20 py-10 lg:grid-cols-[0.8fr_1.7fr_1.1fr_1.4fr] lg:gap-x-12 lg:py-12">
          <div>
            <h2 className="mb-4 text-lg font-bold">{t("menu")}</h2>
            <ul className="space-y-3">
              {menu.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={linkClass}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="order-last col-span-2 lg:order-none lg:col-span-1">
            <h2 className="mb-4 text-lg font-bold">{tNav("services")}</h2>
            <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {services.map((service) => (
                <li key={service.slug}>
                  <Link
                    href={`/${locale}/hizmetler/${service.slug}`}
                    className={linkClass}
                  >
                    {tServices(`items.${service.slug}.title`)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="mb-4 text-lg font-bold">{tExpertise("title")}</h2>
            <ul className="space-y-3">
              {expertiseSectors.map((sector) => (
                <li key={sector.slug}>
                  <Link
                    href={`/${locale}/uzmanlik/${sector.slug}`}
                    className={linkClass}
                  >
                    {tExpertise(`${sector.translationKey}.navTitle`)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="col-span-2 lg:col-span-1">
            <h2 className="mb-4 text-lg font-bold">{t("contact")}</h2>
            <ul className="space-y-3">
              {contacts.map(({ href, label, Icon }) => (
                <li key={href}>
                  <a href={href} className={`flex gap-3 ${linkClass}`}>
                    <Icon aria-hidden className="mt-px h-6 w-6 shrink-0" />
                    <span className="min-w-0 break-words">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-deep/20 pb-8 pt-6 text-sm text-slate-600">
          <p>
            &copy; {new Date().getFullYear()} {t("companyName")}{" "}
            {t("copyright")}
          </p>
        </div>
      </div>

      {/* Sayfanın enine yayılan, alt kısmı ekranın altına gömülen marka yazısı */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1000 60"
        className={`block w-full select-none px-2 text-ink/10 ${wordmarkFont.className}`}
      >
        <text
          x="500"
          y="71"
          textAnchor="middle"
          textLength="990"
          lengthAdjust="spacingAndGlyphs"
          fontSize="92"
          fill="currentColor"
        >
          soraldanismanlik
        </text>
      </svg>
    </footer>
  );
}
