import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin", "/masraf", "/yonetim",
        "/api/admin", "/api/masraf", "/api/yonetim",
        "/*/admin", "/*/masraf", "/*/yonetim",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
