import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/masraf", "/api/admin", "/api/masraf", "/*/admin", "/*/masraf"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
