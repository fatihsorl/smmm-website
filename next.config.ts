import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs"],
  outputFileTracingIncludes: {
    "/api/yonetim/invoices/export": ["./src/data/templates/**/*"],
    "/[locale]": ["./content/blog/**/*"],
    "/[locale]/blog/**": ["./content/blog/**/*"],
    "/sitemap.xml": ["./content/blog/**/*"],
    "/api/cron/sigorta": ["./src/assets/instagram/sigorta.jpg"],
    "/api/cron/reels": ["./src/assets/instagram/*.mp4"],
    "/api/cron/cuma": ["./src/assets/instagram/*.jpg"],
    "/api/cron/linkedin": ["./content/instagram/**/*", "./src/assets/fonts/**/*", "./public/logo.png"],
    "/api/cron/instagram": ["./content/instagram/**/*", "./content/blog/**/*", "./src/assets/fonts/**/*", "./public/logo.png"],
    "/api/instagram/**": ["./content/blog/**/*", "./src/assets/fonts/**/*", "./public/logo.png"],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
  // Instagram görsellerinde yazan kısa adres: soraldanismanlik.com/blog
  async redirects() {
    return [
      { source: "/blog", destination: "/tr/blog", permanent: false },
      { source: "/blog/:slug", destination: "/tr/blog/:slug", permanent: false },
      // Fatura paneli /yonetim içine taşındı.
      { source: "/:locale(tr|en|es)?/admin", destination: "/yonetim", permanent: false },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default withNextIntl(nextConfig);
