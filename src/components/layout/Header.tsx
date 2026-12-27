"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { useLocale, useTranslations } from "next-intl";
import { services } from "@/data/services";
import { expertiseSectors } from "@/data/expertise";
import Collapse from "@/components/Collapse";
import { OFFICE_PHONE, WHATSAPP_URL } from "@/data/contact";
import { PANEL_URL } from "@/lib/site";
import LanguageSwitcher from "./LanguageSwitcher";

type OpenDropdown = "services" | "expertise" | null;
type MobileSection = "services" | "expertise" | null;

const ChevronIcon = ({ className = "" }: { className?: string }) => (
  <svg
    aria-hidden="true"
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2.4}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
  </svg>
);

function DesktopDropdownMenu({
  isOpen,
  children,
}: {
  isOpen: boolean;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.96 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="absolute left-0 top-[calc(100%+1.5rem)] z-[110] min-w-[280px] origin-top overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xl"
        >
          <div className="divide-y divide-slate-200">{children}</div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function DesktopDropdownItem({
  href,
  delay,
  onClick,
  children,
}: {
  href: string;
  delay: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay, duration: 0.18, ease: "easeOut" }}
    >
      <Link
        href={href}
        onClick={onClick}
        className="block px-4 py-3 text-sm leading-snug text-slate-700 transition-colors hover:bg-slate-50 hover:text-primary"
      >
        {children}
      </Link>
    </motion.div>
  );
}

/** Menü açılınca satırlar sırayla aşağıdan yukarı gelir. */
function MobileMenuRow({
  isOpen,
  order,
  children,
}: {
  isOpen: boolean;
  order: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`transition-[opacity,translate] ease-[cubic-bezier(.2,.8,.2,1)] ${
        isOpen
          ? "translate-y-0 opacity-100 duration-700"
          : "translate-y-7 opacity-0 duration-300"
      }`}
      style={{ transitionDelay: isOpen ? `${160 + order * 60}ms` : "0ms" }}
    >
      {children}
    </div>
  );
}

const Header = ({ showBlog = false }: { showBlog?: boolean }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<OpenDropdown>(null);
  const [mobileSection, setMobileSection] = useState<MobileSection>(null);
  const t = useTranslations("navigation");
  const tExpertise = useTranslations("expertise");
  const tServiceCatalog = useTranslations("serviceCatalog");
  const tHome = useTranslations("home");
  const locale = useLocale();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    };
    // Pencere büyütülünce mobil menü gizlenir, sayfa kilitli kalmasın
    const desktop = window.matchMedia("(min-width: 1024px)");
    const handleResize = () => {
      if (desktop.matches) {
        setIsMenuOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    desktop.addEventListener("change", handleResize);

    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", handleKeyDown);
      desktop.removeEventListener("change", handleResize);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    if (!openDropdown) {
      return;
    }

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!target.closest("[data-nav-dropdown]")) {
        setOpenDropdown(null);
      }
    };

    document.addEventListener("click", handleClickOutside);

    return () => document.removeEventListener("click", handleClickOutside);
  }, [openDropdown]);

  const toggleMenu = () => {
    setIsMenuOpen((current) => !current);
    setMobileSection(null);
  };

  const closeMenu = () => {
    setIsMenuOpen(false);
    setMobileSection(null);
  };

  const toggleDropdown = (menu: OpenDropdown) => {
    setOpenDropdown((current) => (current === menu ? null : menu));
  };

  const toggleMobileSection = (section: MobileSection) => {
    setMobileSection((current) => (current === section ? null : section));
  };

  const navTriggerClass =
    "inline-flex items-center gap-1.5 text-base font-medium text-ink underline-offset-[6px] hover:underline";

  const burgerLine =
    "absolute left-[13px] top-[21px] h-0.5 w-[18px] rounded-full transition-[translate,rotate,background-color] duration-[450ms] ease-[cubic-bezier(.7,0,.2,1)]";
  const menuLinkClass =
    "flex w-full items-center justify-between gap-4 py-3 text-left text-[clamp(1.7rem,8.4vw,3rem)] font-medium leading-[1.15] tracking-tight";
  const mobileSections = [
    {
      key: "services" as const,
      label: t("services"),
      links: services.map((service) => ({
        href: `/${locale}/hizmetler/${service.slug}`,
        label: tServiceCatalog(`items.${service.slug}.title`),
      })),
    },
    {
      key: "expertise" as const,
      label: t("expertise"),
      links: expertiseSectors.map((sector) => ({
        href: `/${locale}/uzmanlik/${sector.slug}`,
        label: tExpertise(`${sector.translationKey}.navTitle`),
      })),
    },
  ];

  return (
    <header className="pointer-events-none fixed left-0 right-0 top-0 z-[100]">
      <div className="w-full">
        <div
          className={`pointer-events-auto relative z-[101] mx-3 mt-3 flex h-16 items-center justify-between rounded-full bg-white pl-4 pr-2.5 transition-shadow duration-300 lg:mx-[max(clamp(20px,4.5vw,72px),calc((100%-var(--page-width))/2))] lg:pl-6 lg:pr-3 ${
            isScrolled
              ? "shadow-[0_8px_30px_#16191d29]"
              : "shadow-[0_4px_20px_#16191d17]"
          }`}
        >
          <Link
            href={`/${locale}`}
            onClick={(e) => {
              const hero = document.getElementById("hero");
              if (!hero) return;

              e.preventDefault();
              closeMenu();
              window.scrollTo({
                top: 0,
                behavior: window.innerWidth >= 768 ? "smooth" : "instant",
              });
            }}
            className="flex items-center gap-2 select-none lg:gap-3"
          >
            <span className="h-10 w-10 shrink-0 overflow-hidden lg:h-11 lg:w-11">
              <Image
                src="/logo.png"
                alt="Soral Danışmanlık SMMM Logo"
                width={48}
                height={48}
                priority
                className="w-full h-full object-cover"
              />
            </span>
            <span className="whitespace-nowrap text-[0.9rem] font-bold tracking-tight text-ink min-[360px]:text-lg">
              Soral Danışmanlık
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-5 xl:gap-7">
            <div className="relative" data-nav-dropdown>
              <button
                type="button"
                onClick={() => toggleDropdown("services")}
                className={navTriggerClass}
                aria-expanded={openDropdown === "services"}
              >
                {t("services")}
                <ChevronIcon
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    openDropdown === "services" ? "rotate-180" : ""
                  }`}
                />
              </button>
              <DesktopDropdownMenu isOpen={openDropdown === "services"}>
                {services.map((service, index) => (
                  <DesktopDropdownItem
                    key={service.slug}
                    href={`/${locale}/hizmetler/${service.slug}`}
                    delay={index * 0.03}
                    onClick={() => setOpenDropdown(null)}
                  >
                    {tServiceCatalog(`items.${service.slug}.title`)}
                  </DesktopDropdownItem>
                ))}
              </DesktopDropdownMenu>
            </div>

            <div className="relative" data-nav-dropdown>
              <button
                type="button"
                onClick={() => toggleDropdown("expertise")}
                className={navTriggerClass}
                aria-expanded={openDropdown === "expertise"}
              >
                {t("expertise")}
                <ChevronIcon
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    openDropdown === "expertise" ? "rotate-180" : ""
                  }`}
                />
              </button>
              <DesktopDropdownMenu isOpen={openDropdown === "expertise"}>
                {expertiseSectors.map((sector, index) => (
                  <DesktopDropdownItem
                    key={sector.slug}
                    href={`/${locale}/uzmanlik/${sector.slug}`}
                    delay={index * 0.04}
                    onClick={() => setOpenDropdown(null)}
                  >
                    {tExpertise(`${sector.translationKey}.navTitle`)}
                  </DesktopDropdownItem>
                ))}
              </DesktopDropdownMenu>
            </div>

            {showBlog ? (
              <Link
                href="/tr/blog"
                className={navTriggerClass}
                onClick={() => setOpenDropdown(null)}
              >
                {t("blog")}
              </Link>
            ) : null}
            {/* Panel yalnızca Türkçe */}
            {locale === "tr" ? (
              <a href={PANEL_URL} className={navTriggerClass}>
                Ypanel
              </a>
            ) : null}
            <Link
              href={`/${locale}/iletisim`}
              className={navTriggerClass}
              onClick={() => setOpenDropdown(null)}
            >
              {t("contact")}
            </Link>
            <LanguageSwitcher />
          </nav>

          {/* Mobile: Language Switcher + Menu Button */}
          <div className="flex items-center gap-2 lg:hidden">
            <LanguageSwitcher />
            <button
              type="button"
              className={`relative h-11 w-11 cursor-pointer rounded-full transition-colors duration-300 ${
                isMenuOpen ? "bg-deep" : "bg-soft"
              }`}
              onClick={toggleMenu}
              aria-expanded={isMenuOpen}
              aria-controls="mobile-menu"
              aria-label={isMenuOpen ? "Menüyü kapat" : "Menüyü aç"}
            >
              <span
                aria-hidden
                className={`${burgerLine} ${
                  isMenuOpen
                    ? "translate-y-0 rotate-45 bg-white"
                    : "-translate-y-[3.5px] bg-ink"
                }`}
              />
              <span
                aria-hidden
                className={`${burgerLine} ${
                  isMenuOpen
                    ? "translate-y-0 -rotate-45 bg-white"
                    : "translate-y-[3.5px] bg-ink"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Menü, düğmenin bulunduğu noktadan daire şeklinde açılır */}
        <div
          id="mobile-menu"
          inert={!isMenuOpen}
          className={`pointer-events-auto fixed inset-0 z-[90] flex flex-col justify-between gap-10 overflow-y-auto overscroll-contain bg-soft px-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-28 text-ink transition-[clip-path,visibility] duration-[600ms] ease-[cubic-bezier(.7,0,.2,1)] lg:hidden ${
            isMenuOpen
              ? "visible [clip-path:circle(150vmax_at_calc(100%-44px)_44px)]"
              : "invisible [clip-path:circle(0px_at_calc(100%-44px)_44px)]"
          }`}
        >
          <nav>
            {mobileSections.map((section, index) => (
              <MobileMenuRow
                key={section.key}
                isOpen={isMenuOpen}
                order={index}
              >
                <button
                  type="button"
                  onClick={() => toggleMobileSection(section.key)}
                  className={`cursor-pointer ${menuLinkClass}`}
                  aria-expanded={mobileSection === section.key}
                  aria-controls={`mobile-${section.key}`}
                >
                  {section.label}
                  <ChevronIcon
                    className={`h-6 w-6 shrink-0 text-deep transition-transform duration-500 ${
                      mobileSection === section.key ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <Collapse
                  id={`mobile-${section.key}`}
                  open={mobileSection === section.key}
                >
                  <ul className="pb-4">
                    {section.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          onClick={closeMenu}
                          className="block py-2.5 text-lg text-slate-700 transition-colors hover:text-deep"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Collapse>
              </MobileMenuRow>
            ))}
            {showBlog ? (
              <MobileMenuRow isOpen={isMenuOpen} order={2}>
                <Link
                  href="/tr/blog"
                  onClick={closeMenu}
                  className={menuLinkClass}
                >
                  {t("blog")}
                </Link>
              </MobileMenuRow>
            ) : null}
            {locale === "tr" ? (
              <MobileMenuRow isOpen={isMenuOpen} order={3}>
                <a href={PANEL_URL} onClick={closeMenu} className={menuLinkClass}>
                  Ypanel
                </a>
              </MobileMenuRow>
            ) : null}
            <MobileMenuRow isOpen={isMenuOpen} order={4}>
              <Link
                href={`/${locale}/iletisim`}
                onClick={closeMenu}
                className={menuLinkClass}
              >
                {t("contact")}
              </Link>
            </MobileMenuRow>
          </nav>
          <MobileMenuRow isOpen={isMenuOpen} order={5}>
            <div className="-mx-3 grid grid-cols-2 gap-2.5 text-center text-[0.95rem] font-bold text-white">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center rounded-full bg-[#0f7a43] px-2 py-4 leading-tight"
              >
                {tHome("whatsapp")}
              </a>
              <a
                href={`tel:+${OFFICE_PHONE}`}
                className="flex items-center justify-center rounded-full bg-deep px-2 py-4 leading-tight"
              >
                {tHome("callUs")}
              </a>
            </div>
          </MobileMenuRow>
        </div>
      </div>
    </header>
  );
};

export default Header;
