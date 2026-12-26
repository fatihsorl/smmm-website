import type { Metadata } from "next";

/** Paneller site iskeletini kullanmadığı için sekme ikonları burada bağlanır. */
export const panelIcons: Metadata["icons"] = {
  icon: [
    { url: "/favicon/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    { url: "/favicon/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    { url: "/favicon/favicon-96x96.png", sizes: "96x96", type: "image/png" },
    { url: "/favicon/android-icon-192x192.png", sizes: "192x192", type: "image/png" },
  ],
  apple: [{ url: "/favicon/apple-icon-180x180.png", sizes: "180x180", type: "image/png" }],
};
