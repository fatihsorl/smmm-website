import type { MetadataRoute } from "next";
import { expertiseSectors } from "@/data/expertise";
import { getAllServiceSlugs } from "@/data/service-content";
import { locales } from "@/i18n/config";
import { localeUrl } from "@/lib/seo";
import { getAllPosts } from "@/lib/blog";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const locale of locales) {
    entries.push({
      url: localeUrl(locale),
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    });

    entries.push({
      url: localeUrl(locale, "/iletisim"),
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    });

    for (const slug of getAllServiceSlugs()) {
      entries.push({
        url: localeUrl(locale, `/hizmetler/${slug}`),
        lastModified,
        changeFrequency: "monthly",
        priority: 0.9,
      });
    }

    for (const sector of expertiseSectors) {
      entries.push({
        url: localeUrl(locale, `/uzmanlik/${sector.slug}`),
        lastModified,
        changeFrequency: "monthly",
        priority: 0.9,
      });
    }
  }

  entries.push({
    url: localeUrl("tr", "/muhasebe-paneli"),
    lastModified,
    changeFrequency: "monthly",
    priority: 0.8,
  });

  const posts = getAllPosts().filter((post) => !post.draft);
  if (posts.length > 0) {
    entries.push({
      url: localeUrl("tr", "/blog"),
      lastModified: new Date(posts[0].updated ?? posts[0].date),
      changeFrequency: "daily",
      priority: 0.8,
    });

    for (const post of posts) {
      entries.push({
        url: localeUrl("tr", `/blog/${post.slug}`),
        lastModified: new Date(post.updated ?? post.date),
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }
  }

  return entries;
}
