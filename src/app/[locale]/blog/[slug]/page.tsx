import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import BlogHero from "@/components/blog/BlogHero";
import PostCard from "@/components/blog/PostCard";
import {
  BLOG_LOCALES,
  blogCategories,
  formatPostDate,
  getAllPosts,
  getPost,
} from "@/lib/blog";
import { absoluteUrl, buildPageMetadata, localeUrl } from "@/lib/seo";

type BlogPostPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  // Diğer diller sayfada /tr'ye yönlendirilir.
  return ["tr", "en", "es"].flatMap((locale) =>
    getAllPosts().map((post) => ({ locale, slug: post.slug })),
  );
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) {
    return { title: "Yazı Bulunamadı | Soral Danışmanlık" };
  }

  return {
    ...buildPageMetadata({
      locale: "tr",
      path: `/blog/${post.slug}`,
      title: `${post.title} | Soral Danışmanlık`,
      description: post.description,
      availableLocales: BLOG_LOCALES,
      type: "article",
      publishedTime: post.date,
      modifiedTime: post.updated ?? post.date,
    }),
    ...(post.draft ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { locale, slug } = await params;
  if (locale !== "tr") {
    redirect(`/tr/blog/${slug}`);
  }

  const post = getPost(slug);
  if (!post) {
    notFound();
  }

  const related = getAllPosts()
    .filter((item) => item.slug !== post.slug)
    .sort(
      (a, b) =>
        Number(b.category === post.category) -
        Number(a.category === post.category),
    )
    .slice(0, 3);

  const url = localeUrl("tr", `/blog/${post.slug}`);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description,
      datePublished: post.date,
      dateModified: post.updated ?? post.date,
      inLanguage: "tr-TR",
      mainEntityOfPage: url,
      url,
      articleSection: blogCategories[post.category],
      keywords: post.tags.join(", "),
      author: { "@type": "Organization", name: "Soral Danışmanlık" },
      publisher: {
        "@type": "Organization",
        name: "Soral Danışmanlık",
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl("/favicon/android-icon-192x192.png"),
        },
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: localeUrl("tr") },
        { "@type": "ListItem", position: 2, name: "Blog", item: localeUrl("tr", "/blog") },
        { "@type": "ListItem", position: 3, name: post.title, item: url },
      ],
    },
  ];

  return (
    <article className="bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <BlogHero
        backHref="/tr/blog"
        backLabel="Tüm Yazılar"
        eyebrow={blogCategories[post.category]}
        title={post.title}
      >
        <p className="mt-4 text-sm text-slate-200">
          <time dateTime={post.date}>{formatPostDate(post.date)}</time>
          {post.updated ? (
            <>
              <span aria-hidden> · </span>
              Güncellendi:{" "}
              <time dateTime={post.updated}>{formatPostDate(post.updated)}</time>
            </>
          ) : null}
          <span aria-hidden> · </span>
          {post.readingMinutes} dk okuma
        </p>
      </BlogHero>

      <section className="bg-[linear-gradient(180deg,#ffffff_0%,#f4f9ff_100%)] py-12 md:py-16">
        <div className="container">
          {post.draft ? (
            <p className="mb-8 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
              Bu yazı taslak. Yalnızca yerelde görünür; yayınlamak için dosyadaki{" "}
              <code>draft: true</code> satırını <code>draft: false</code> yapın.
            </p>
          ) : null}

          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.72fr)_minmax(220px,0.28fr)]">
            <div>
              <div
                className="blog-prose"
                dangerouslySetInnerHTML={{ __html: post.html }}
              />

              <aside className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm leading-6 text-slate-600">
                <p>
                  Bu yazı genel bilgilendirme amacıyla hazırlanmıştır ve yayın
                  tarihindeki mevzuata dayanır. Mevzuat sık değiştiği için
                  işletmenize özel kararlar almadan önce güncel durumu bir mali
                  müşavirle değerlendirmeniz önerilir.
                </p>
                <p className="mt-3">
                  Bu konudaki sorularınız için{" "}
                  <Link
                    href="/tr/iletisim"
                    className="font-semibold text-primary underline underline-offset-4"
                  >
                    bize ulaşabilirsiniz
                  </Link>
                  .
                </p>
              </aside>
            </div>

            {post.headings.length > 1 ? (
              <aside className="hidden lg:sticky lg:top-40 lg:block lg:self-start">
                <nav
                  aria-label="Bu yazıda"
                  className="border-l border-slate-200 pl-5"
                >
                  <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
                    Bu yazıda
                  </p>
                  <ul className="space-y-3">
                    {post.headings.map((heading) => (
                      <li key={heading.id}>
                        <a
                          href={`#${heading.id}`}
                          className="text-sm leading-relaxed text-slate-700 transition-colors hover:text-primary hover:underline"
                        >
                          {heading.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              </aside>
            ) : null}
          </div>

          {related.length > 0 ? (
            <section className="mt-16 border-t border-slate-200 pt-10">
              <h2 className="mb-6 text-xl font-bold text-slate-950">
                Diğer yazılar
              </h2>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {related.map((item) => (
                  <PostCard key={item.slug} post={item} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </section>
    </article>
  );
}
