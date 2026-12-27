import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { WHATSAPP_URL } from "@/data/contact";
import { panelIcons } from "@/lib/panel-icons";
import { PANEL_URL, SITE_URL } from "@/lib/site";
import "../globals.css";

const archivo = Archivo({ subsets: ["latin", "latin-ext"], variable: "--font-site" });

export const metadata: Metadata = { metadataBase: new URL(PANEL_URL), icons: panelIcons };

export const viewport: Viewport = { themeColor: "#0f2a4d" };

/** Panelin kendi sitesi: ofisin web sitesindeki menü burada yok, giriş düğmesi var. */
export default function PanelSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={archivo.variable}>
      <body className="min-h-screen bg-white text-ink antialiased">
        <header className="bg-[#0f2a4d] text-white">
          <div className="home-container flex items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3">
              <Image src="/logo.png" alt="" width={40} height={40} className="h-10 w-10 rounded bg-white object-contain" />
              <p className="font-bold leading-tight">
                Soral Danışmanlık
                <span className="block text-sm font-normal text-white/75">Muhasebe paneli</span>
              </p>
            </div>
            <Link href="/yonetim" prefetch={false} className="shrink-0 rounded-md border border-white/40 px-4 py-2.5 font-bold transition-colors hover:bg-white/10">
              Giriş yapın
            </Link>
          </div>
        </header>
        {children}
        <footer className="border-t border-slate-200">
          <div className="home-container flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-8 text-slate-700">
            <p>Panel, Soral Danışmanlık tarafından geliştirilir.</p>
            <div className="flex flex-wrap gap-x-6 gap-y-2 font-semibold text-deep">
              <a href={SITE_URL} className="underline underline-offset-4">Ofisimizin sitesi</a>
              <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">WhatsApp</a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
