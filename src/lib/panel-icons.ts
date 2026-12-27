import type { Metadata } from "next";

/** Yönetim panelinin (yonetim.soraldanismanlik.com) kendi logosu ve simgeleri. */
export const OFFICE_LOGO = "/panel/logo.svg";
export const officeIcons: Metadata["icons"] = {
  icon: [
    { url: "/panel/simge.svg", type: "image/svg+xml" },
    { url: "/panel/simge-32.png", sizes: "32x32", type: "image/png" },
  ],
  apple: [{ url: "/panel/simge-180.png", sizes: "180x180", type: "image/png" }],
};

/**
 * Avukat paneli site iskeletini kullanmadığı için sekme ikonları burada bağlanır.
 * Sekmede siteden ayrılsın diye gri; ana ekran ikonu siteyle aynı.
 */
export const panelIcons: Metadata["icons"] = {
  icon: [
    { url: "/favicon/panel-16x16.png", sizes: "16x16", type: "image/png" },
    { url: "/favicon/panel-32x32.png", sizes: "32x32", type: "image/png" },
    { url: "/favicon/panel-96x96.png", sizes: "96x96", type: "image/png" },
    { url: "/favicon/panel-192x192.png", sizes: "192x192", type: "image/png" },
  ],
  apple: [{ url: "/favicon/apple-icon-180x180.png", sizes: "180x180", type: "image/png" }],
};
