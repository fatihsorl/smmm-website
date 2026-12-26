import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { locales, defaultLocale } from "./i18n/config";

const intlMiddleware = createMiddleware({
  locales,
  defaultLocale,
  localePrefix: "always",
});

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Adres Türkçe harfle yazılırsa da panel açılsın: /yönetim
  if (/^(?:\/(?:tr|en|es))?\/y(?:ö|%C3%B6)netim\/?$/i.test(pathname)) {
    return NextResponse.redirect(new URL("/yonetim", request.url));
  }
  // Paneller çevrilmiyor; /tr/admin ve /tr/masraf gibi adresler de aynı sayfayı açar.
  const panel = /^\/(?:tr|en|es)(\/(?:admin|masraf|yonetim))\/?$/.exec(pathname);
  if (panel) {
    const url = request.nextUrl.clone();
    url.pathname = panel[1];
    return NextResponse.rewrite(url);
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: ["/", "/(tr|en|es)/:path*", "/y%C3%B6netim", "/yönetim"],
};
