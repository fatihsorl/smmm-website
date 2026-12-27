import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { locales, defaultLocale } from "./i18n/config";

const intlMiddleware = createMiddleware({
  locales,
  defaultLocale,
  localePrefix: "always",
});

const PANEL_PAGE = /^\/(?:giris|demo|muhasebe-paneli)\/?$/;
/** Panelin eski adresi; panel sitesinde girişe gider, ofisin sitesinde yoktur. */
const OLD_PANEL_PAGE = /^\/(?:yonetim|yönetim|y%C3%B6netim)\/?$/i;

/**
 * İki ayrı site: yonetim.soraldanismanlik.com panelin (satış sayfası, demo, giriş),
 * www.soraldanismanlik.com ofisin sitesidir. Birinin sayfaları diğerinde açılmaz.
 * Önizleme ve yerel adreslerde hepsi tek adreste açılır.
 */
export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") ?? "";
  const path = pathname.replace(/^\/(?:tr|en|es)(?=\/|$)/, "") || "/";
  const go = (to: string) => NextResponse.redirect(new URL(to, request.url));

  if (host.startsWith("yonetim.")) {
    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/muhasebe-paneli", request.url));
    }
    if (pathname === "/giris" || pathname === "/demo") {
      return NextResponse.next();
    }
    return go(OLD_PANEL_PAGE.test(path) ? "/giris" : "/");
  }
  if (PANEL_PAGE.test(path) || OLD_PANEL_PAGE.test(path)) {
    const officeSite = host === "soraldanismanlik.com" || host === "www.soraldanismanlik.com";
    // Bu adreste sayfa yok: sitenin kendi "bulunamadı" sayfası açılır.
    return officeSite || !PANEL_PAGE.test(pathname)
      ? NextResponse.rewrite(new URL("/tr/bulunamadi", request.url))
      : NextResponse.next();
  }
  // Avukat paneli çevrilmiyor; /tr/masraf da aynı sayfayı açar.
  if (/^\/masraf\/?$/.test(path)) {
    return pathname === path ? NextResponse.next() : NextResponse.rewrite(new URL("/masraf", request.url));
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: ["/", "/(tr|en|es)/:path*", "/y%C3%B6netim", "/yönetim", "/yonetim", "/giris", "/demo", "/muhasebe-paneli", "/masraf"],
};
