import type { Metadata } from "next";
import { redirect } from "next/navigation";
import BlogHero from "@/components/blog/BlogHero";
import PostCard from "@/components/blog/PostCard";
import { BLOG_LOCALES, getAllPosts } from "@/lib/blog";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Blog: Vergi, SGK ve Mevzuat Rehberi | Soral Danışmanlık";
const DESCRIPTION =
  "Vergi, SGK, şirket kuruluşu ve mevzuat değişiklikleri hakkında işletmeler için sade ve güncel bilgilendirme yazıları.";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    locale: "tr",
    path: "/blog",
    title: TITLE,
    description: DESCRIPTION,
    availableLocales: BLOG_LOCALES,
  });
}

export default async function BlogIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== "tr") {
    redirect("/tr/blog");
  }

  const posts = getAllPosts();

  return (
    <div className="bg-white">
      <BlogHero
        backHref="/tr"
        backLabel="Anasayfaya Dön"
        eyebrow="Blog"
        title="Vergi, SGK ve mevzuat hakkında bilmeniz gerekenler"
      >
        <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-200 md:text-base">
          Güncel mevzuat değişikliklerini, beyanname dönemlerini ve işletmelerin
          sık sorduğu konuları sade bir dille anlatıyoruz.
        </p>
      </BlogHero>

      <section className="bg-[linear-gradient(180deg,#ffffff_0%,#f4f9ff_100%)] py-12 md:py-16">
        <div className="container">
          {posts.length === 0 ? (
            <p className="text-center text-slate-600">
              Yakında ilk yazılarımızı burada paylaşacağız.
            </p>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <PostCard key={post.slug} post={post} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
