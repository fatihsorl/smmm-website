import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import PanelMotion from "@/components/panel/PanelMotion";
import { officeIcons } from "@/lib/panel-icons";
import "../globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Demo | Soral Danışmanlık Muhasebe Paneli",
  icons: officeIcons,
  robots: { index: false, follow: true },
};

export const viewport: Viewport = { themeColor: "#0f2a4d" };

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={inter.variable}>
      <body className="min-h-screen bg-[#f6f9ff] text-[#102033] antialiased">
        <PanelMotion>{children}</PanelMotion>
      </body>
    </html>
  );
}
