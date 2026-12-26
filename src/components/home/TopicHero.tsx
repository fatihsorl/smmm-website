"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { withFromHome } from "@/lib/navigation";

const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1800&q=80`;

const topics = [
  {
    key: "company",
    slug: "sirket-acilisleri",
    image: photo("1556740738-b6a63e27c4df"),
    position: "50% 40%",
  },
  {
    key: "accounting",
    slug: "muhasebe-hizmetleri",
    image: photo("1553413077-190dd305871c"),
    position: "50% 50%",
  },
  {
    key: "payroll",
    slug: "bordrolama-hizmetleri",
    image: photo("1504307651254-35680f356dfd"),
    position: "50% 45%",
  },
  {
    key: "tax",
    slug: "vergi-danismanligi",
    image: photo("1450101499163-c8848c66ca85"),
    position: "50% 50%",
  },
  {
    key: "incentives",
    slug: "tesvik-takip-hizmetleri",
    image: photo("1581091226825-a6a2a5aee158"),
    position: "60% 50%",
  },
] as const;

/** Açılış: ziyaretçi konusunu seçer, seçilen fotoğraf genişleyip açıklamasını gösterir. */
export default function TopicHero() {
  const t = useTranslations("home");
  const locale = useLocale();
  const [active, setActive] = useState(0);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  /** Bilgisayarda fare üzerine gelince açılır; kısa bekleme, geçip giden fareyi yok sayar. */
  const openOnHover = (event: React.PointerEvent, index: number) => {
    clearTimeout(hoverTimer.current);
    if (
      event.pointerType !== "mouse" ||
      !window.matchMedia("(min-width: 1024px)").matches
    ) {
      return;
    }
    hoverTimer.current = setTimeout(() => setActive(index), 90);
  };

  return (
    <section
      id="hero"
      className="bg-[linear-gradient(var(--color-soft),#ffffff_11rem)] pt-20"
    >
      <div className="home-gutter flex flex-col gap-3 pb-6 pt-5 lg:flex-row lg:items-end lg:justify-between lg:gap-10 lg:pb-7">
        <h1 className="text-[1.75rem] font-bold leading-[1.1] tracking-tight text-ink text-balance lg:text-[clamp(2rem,2.9vw,2.75rem)]">
          {t("title")}
        </h1>
        <p className="max-w-[30rem] text-base text-slate-600 lg:text-[1.0625rem]">
          {t("subtitle")}
        </p>
      </div>

      <div className="xl:px-[max(clamp(20px,4.5vw,72px),calc((100%-1240px)/2))]">
        <ul className="@container flex flex-col gap-1 lg:h-[clamp(430px,61svh,640px)] lg:flex-row xl:overflow-hidden xl:rounded-lg">
          {topics.map((topic, index) => {
            const isActive = index === active;
            // Fotoğraflar kenara dayalıyken ilk yazı sayfa kenar boşluğuna hizalanır
            const gutter =
              index === 0 ? "lg:pl-[clamp(20px,4.5vw,72px)] xl:pl-5" : "";

            return (
              <li
                key={topic.key}
                onPointerEnter={(event) => openOnHover(event, index)}
                onPointerLeave={() => clearTimeout(hoverTimer.current)}
                className={`relative overflow-hidden bg-shade text-white transition-[height,flex-grow] duration-700 ease-[cubic-bezier(.25,.8,.25,1)] lg:h-auto lg:min-w-0 lg:basis-0 ${
                  isActive ? "h-[17.5rem] lg:grow-[2.5]" : "h-[5.25rem] lg:grow"
                }`}
              >
                <Image
                  src={topic.image}
                  alt=""
                  fill
                  priority={index === 0}
                  sizes="(min-width: 1024px) 45vw, 100vw"
                  className="object-cover"
                  style={{ objectPosition: topic.position }}
                />
                <div
                  aria-hidden
                  className={`absolute inset-0 bg-shade/60 transition-opacity duration-500 lg:bg-transparent lg:bg-[linear-gradient(transparent_30%,color-mix(in_srgb,var(--color-shade)_90%,transparent)_78%)] ${
                    isActive ? "opacity-0" : "opacity-100"
                  }`}
                />
                <div
                  aria-hidden
                  className={`absolute inset-0 bg-[linear-gradient(transparent_10%,color-mix(in_srgb,var(--color-shade)_90%,transparent)_58%)] transition-opacity duration-500 lg:bg-[linear-gradient(transparent_30%,color-mix(in_srgb,var(--color-shade)_90%,transparent)_72%)] ${
                    isActive ? "opacity-100" : "opacity-0"
                  }`}
                />

                {/* Kapalı ve açık yazı ayrı katmanlar: panel genişlerken satırlar kaymaz */}
                <h2 className="absolute inset-0">
                  <button
                    type="button"
                    aria-expanded={isActive}
                    aria-controls={`topic-${topic.key}`}
                    onClick={() => setActive(index)}
                    className={`flex h-full w-full cursor-pointer items-center px-5 text-left lg:items-end lg:pb-7 ${gutter} focus-visible:underline focus-visible:outline-none`}
                  >
                    <span
                      className={`text-lg font-bold leading-tight tracking-tight transition-opacity lg:shrink-0 ${
                        index === 0
                          ? "lg:w-[calc(15.3cqw-clamp(20px,4.5vw,72px)-0.75rem)] xl:w-[calc(15.3cqw-2.25rem)]"
                          : "lg:w-[calc(15.3cqw-2.25rem)]"
                      } lg:text-[clamp(1rem,1.45cqw,1.4rem)] ${
                        isActive
                          ? "opacity-0 duration-150"
                          : "opacity-100 delay-300 duration-300"
                      }`}
                    >
                      {t(`topics.${topic.key}.title`)}
                    </span>
                  </button>
                </h2>
                <div
                  id={`topic-${topic.key}`}
                  inert={!isActive}
                  className={`pointer-events-none absolute bottom-0 left-0 w-full px-5 pb-5 transition-[opacity,translate] ease-out lg:w-[38cqw] lg:pb-7 ${gutter} ${
                    isActive
                      ? "translate-y-0 opacity-100 delay-200 duration-500"
                      : "translate-y-4 opacity-0 duration-150"
                  }`}
                >
                  <p
                    aria-hidden
                    className="text-[1.35rem] font-bold leading-tight tracking-tight lg:text-[clamp(1.35rem,2vw,1.8rem)]"
                  >
                    {t(`topics.${topic.key}.title`)}
                  </p>
                  <p className="mt-2.5 text-base leading-normal lg:max-w-[24rem] lg:text-[1.0625rem]">
                    {t(`topics.${topic.key}.text`)}
                  </p>
                  <Link
                    href={withFromHome(`/${locale}/hizmetler/${topic.slug}`)}
                    className="pointer-events-auto mt-4 inline-block bg-white px-4 py-3 text-[0.95rem] font-bold text-deep transition-colors hover:bg-[#dbe7f5]"
                  >
                    {t(`topics.${topic.key}.link`)}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
