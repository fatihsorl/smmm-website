import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import PanelMotion from "@/components/panel/PanelMotion";
import { panelIcons } from "@/lib/panel-icons";
import "../globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Yönetim Paneli | Soral Danışmanlık",
  icons: { ...(panelIcons as object), apple: [{ url: "/favicon/yonetim-180.png", sizes: "180x180", type: "image/png" }] },
  // Telefonun ana ekranına uygulama gibi eklenebilsin.
  manifest: "/yonetim.webmanifest",
  appleWebApp: { capable: true, title: "Soral Panel", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0f2a4d" };

export default function YonetimLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={inter.variable}>
      <body className="min-h-screen bg-[#f6f9ff] text-[#102033] antialiased">
        <PanelMotion>{children}</PanelMotion>
      </body>
    </html>
  );
}
