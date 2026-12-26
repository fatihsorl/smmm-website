import type { Metadata } from "next";
import { Inter } from "next/font/google";
import PanelMotion from "@/components/panel/PanelMotion";
import { panelIcons } from "@/lib/panel-icons";
import "../globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Müvekkil Masraf Takibi | Soral Danışmanlık",
  icons: panelIcons,
  robots: { index: false, follow: false },
};

export default function MasrafLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={inter.variable}>
      <body className="min-h-screen bg-[#f6f9ff] text-[#102033] antialiased print:bg-white">
        <PanelMotion>{children}</PanelMotion>
      </body>
    </html>
  );
}
