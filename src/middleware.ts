import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { locales, defaultLocale } from "./i18n/config";
import { PANEL_URL, SITE_URL } from "./lib/site";

const intlMiddleware = createMiddleware({
  locales,
  defaultLocale,
  localePrefix: "always",
});

/** Panelin sayfaları; yönetim, Türkçe harfle yazılırsa da açılsın. */
const PANEL_PAGE = /^\/(yonetim|yönetim|y%C3%B6netim|demo|muhasebe-paneli)\/?$/i;

/**
 * yonetim.soraldanismanlik.com panelin kendi sitesidir: satış sayfası, demo ve giriş.
 * www.soraldanismanlik.com ofisin web sitesidir. Biri diğerinin sayfasında istenirse asıl adresine gider.
 * Önizleme ve yerel adreslerde hepsi tek adreste açılır.
 */
export default function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const host = request.headers.get("host") ?? "";
  const onPanelSite = host.startsWith("yonetim.");
  const path = pathname.replace(/^\/(?:tr|en|es)(?=\/|$)/, "") || "/";
  const name = PANEL_PAGE.exec(path)?.[1].toLowerCase().replace(/ö|%c3%b6/, "o");

  if (onPanelSite && pathname === "/") {
    return NextResponse.rewrite(new URL("/muhasebe-paneli", request.url));
  }
  if (name) {
    // Satış sayfası panel sitesinin ana sayfasıdır.
    const target = name === "muhasebe-paneli" && (onPanelSite || isOfficeSite(host)) ? "/" : `/${name}`;
    if (isOfficeSite(host)) {
      return NextResponse.redirect(new URL(target + search, PANEL_URL));
    }
    return pathname === target ? NextResponse.next() : NextResponse.redirect(new URL(target + search, request.url));
  }
  if (onPanelSite) {
    return NextResponse.redirect(path === "/" ? new URL("/", request.url) : new URL(pathname + search, SITE_URL));
  }
  // Avukat paneli çevrilmiyor; /tr/masraf da aynı sayfayı açar.
  if (/^\/masraf\/?$/.test(path)) {
    return pathname === path ? NextResponse.next() : NextResponse.rewrite(new URL("/masraf", request.url));
  }

  return intlMiddleware(request);
}

function isOfficeSite(host: string) {
  return host === "soraldanismanlik.com" || host === "www.soraldanismanlik.com";
}

export const config = {
  matcher: ["/", "/(tr|en|es)/:path*", "/y%C3%B6netim", "/yönetim", "/yonetim", "/demo", "/muhasebe-paneli", "/masraf"],
};
