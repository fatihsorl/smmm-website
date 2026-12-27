import type { Metadata, Viewport } from "next";
import { Mona_Sans } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { WHATSAPP_URL } from "@/data/contact";
import { panelIcons } from "@/lib/panel-icons";
import { PANEL_URL } from "@/lib/site";
import "../globals.css";

const mona = Mona_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-site" });

export const metadata: Metadata = { metadataBase: new URL(PANEL_URL), icons: panelIcons };

export const viewport: Viewport = { themeColor: "#ffffff" };

/** Panelin kendi sitesi: ofisin web sitesindeki menü burada yok, giriş düğmesi var. */
export default function PanelSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={mona.variable}>
      <body className="antialiased">
        <div className="min-h-screen bg-white text-[#14202e]">
          <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
            <div className="flex items-center gap-2.5">
              <Image src="/logo.png" alt="" width={40} height={40} className="h-10 w-10" />
              <p className="text-lg font-bold tracking-tight">Soral Panel</p>
            </div>
            <Link href="/giris" prefetch={false} className="rounded-full border-2 border-[#14202e] px-5 py-2 font-semibold transition-colors hover:bg-[#14202e] hover:text-white">
              Giriş yapın
            </Link>
          </header>
          {children}
          <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-8 gap-y-2 px-5 py-8 text-[#46566b] sm:px-8">
            <p>Soral Panel, Soral Danışmanlık’ın yazılımıdır.</p>
            <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="font-semibold text-[#2058a0] underline underline-offset-4">WhatsApp’tan yazın</a>
          </footer>
        </div>
      </body>
    </html>
  );
}
