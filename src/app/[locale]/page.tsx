import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LatestPosts, TaxDates } from "@/components/home/CurrentInfo";
import PanelSection from "@/components/home/PanelSection";
import HomePage from "@/components/home/HomePage";
import { buildPageMetadata } from "@/lib/seo";

type HomePageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({
  params,
}: HomePageProps): Promise<Metadata> {
  const { locale } = await params;
  const tSeo = await getTranslations({ locale, namespace: "seo" });

  return buildPageMetadata({
    locale,
    title: tSeo("homeTitle"),
    description: tSeo("homeDescription"),
    siteName: tSeo("siteName"),
  });
}

/** Vergi takvimi güncel kalsın diye sayfa saatte bir yenilenir. */
export const revalidate = 3600;

export default async function Page({ params }: HomePageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const isTurkish = locale === "tr";

  return (
    <HomePage
      panel={isTurkish ? <PanelSection /> : null}
      taxDates={isTurkish ? <TaxDates /> : null}
      latestPosts={isTurkish ? <LatestPosts /> : null}
    />
  );
}
