import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/masraf", "/admin", "/api/admin", "/tr/admin", "/en/admin", "/es/admin"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
