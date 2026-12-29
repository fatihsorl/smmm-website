import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { blogCategories, type BlogPostMeta } from "@/lib/blog";

/**
 * Instagram görselleri: blog yazısından otomatik üretilir.
 * - post:  1080×1350 (Instagram dikey gönderi)
 * - story: 1080×1920 (hikâye)
 * Instagram API yalnızca JPEG kabul ettiği için PNG çıktısı JPEG'e çevrilir.
 */

export type CardFormat = "post" | "story";

export const CARD_SIZES: Record<CardFormat, { width: number; height: number }> = {
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

/** Profilde sırayla dönen iki tema (bkz. queue.ts, themeForIndex). */
export type CardTheme = "blue" | "white";

export const THEMES = {
  blue: {
    background: "#0a1630",
    gradient: "linear-gradient(160deg, #0a1630 0%, #12285a 55%, #21579f 100%)",
    title: "#ffffff",
    text: "rgba(255,255,255,0.92)",
    subtle: "rgba(255,255,255,0.7)",
    footer: "rgba(255,255,255,0.78)",
    accent: "#5b9bf0",
    outerRing: "rgba(255,255,255,0.08)",
    innerRing: "rgba(91,155,240,0.18)",
    badgeText: "#ffffff",
    badgeBackground: "rgba(91,155,240,0.18)",
    badgeBorder: "#5b9bf0",
    logoBorder: "#ffffff",
  },
  white: {
    background: "#ffffff",
    gradient: "linear-gradient(160deg, #ffffff 0%, #ffffff 50%, #e3ecf5 100%)",
    title: "#0f2747",
    text: "#3a4658",
    subtle: "#66738a",
    footer: "#66738a",
    accent: "#21579f",
    outerRing: "rgba(33,87,159,0.10)",
    innerRing: "rgba(33,87,159,0.18)",
    badgeText: "#21579f",
    badgeBackground: "#edf3fa",
    badgeBorder: "#21579f",
    logoBorder: "#d5dfea",
  },
} satisfies Record<CardTheme, Record<string, string>>;

const ROOT = process.cwd();

function readAsset(...segments: string[]) {
  return fs.readFileSync(path.join(ROOT, ...segments));
}

let cachedAssets: {
  fonts: { name: string; data: Buffer; weight: 500 | 700 | 800; style: "normal" }[];
  logo: string;
} | null = null;

export function assets() {
  if (!cachedAssets) {
    cachedAssets = {
      fonts: ([500, 700, 800] as const).map((weight) => ({
        name: "Inter",
        data: readAsset("src", "assets", "fonts", `Inter-${weight}.ttf`),
        weight,
        style: "normal" as const,
      })),
      logo: `data:image/png;base64,${readAsset("public", "logo.png").toString("base64")}`,
    };
  }
  return cachedAssets;
}

export function sourceLabel(source?: string) {
  if (!source) return null;
  if (source.includes("gib.gov.tr")) return "Gelir İdaresi Başkanlığı";
  if (source.includes("sgk.gov.tr")) return "Sosyal Güvenlik Kurumu";
  if (source.includes("resmigazete.gov.tr")) return "Resmî Gazete";
  return null;
}

/** Yarıda kesilmiş metni son tam cümlede bitirir. */
export function wholeSentences(text: string) {
  const trimmed = text.trim();
  if (/[.!?…]$/.test(trimmed)) return trimmed;
  return trimmed.match(/^[\s\S]*[.!?…](?=\s)/)?.[0] ?? trimmed;
}

/** Başlık uzunluğuna göre yazı boyutu: kısa başlık büyük, uzun başlık küçük. */
function titleSize(title: string, format: CardFormat) {
  const base = format === "story" ? 84 : 76;
  if (title.length > 90) return base - 22;
  if (title.length > 65) return base - 14;
  if (title.length > 45) return base - 6;
  return base;
}

function Card({ post, format, theme }: { post: BlogPostMeta; format: CardFormat; theme: CardTheme }) {
  const colors = THEMES[theme];
  const { logo } = assets();
  const isStory = format === "story";
  const source = sourceLabel(post.source);
  const category = blogCategories[post.category] ?? "Bilgilendirme";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Inter",
        color: colors.title,
        backgroundColor: colors.background,
        backgroundImage: colors.gradient,
        padding: isStory ? "150px 80px 140px" : "72px 80px",
        position: "relative",
      }}
    >
      {/* Dekoratif halkalar */}
      <div
        style={{
          position: "absolute",
          top: -220,
          right: -220,
          width: 640,
          height: 640,
          borderRadius: 9999,
          border: `2px solid ${colors.outerRing}`,
          display: "flex",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: -120,
          right: -120,
          width: 440,
          height: 440,
          borderRadius: 9999,
          border: `2px solid ${colors.innerRing}`,
          display: "flex",
        }}
      />

      {/* Üst bant: logo ve kategori */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div
            style={{
              display: "flex",
              width: 92,
              height: 92,
              borderRadius: 22,
              backgroundColor: "#ffffff",
              border: `2px solid ${colors.logoBorder}`,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} width={70} height={70} alt="" />
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.5 }}>
              Soral Danışmanlık
            </div>
            <div style={{ fontSize: 24, fontWeight: 500, color: colors.subtle }}>
              Mali Müşavirlik
            </div>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            padding: "12px 24px",
            borderRadius: 9999,
            color: colors.badgeText,
            backgroundColor: colors.badgeBackground,
            border: `2px solid ${colors.badgeBorder}`,
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: 2,
          }}
        >
          {category.toLocaleUpperCase("tr")}
        </div>
      </div>

      {/* Başlık: üst bandın hemen altında */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          justifyContent: "flex-start",
          paddingTop: isStory ? 200 : 130,
          gap: isStory ? 52 : 40,
        }}
      >
        <div style={{ display: "flex", width: 120, height: 10, borderRadius: 9999, backgroundColor: colors.accent }} />
        <div
          style={{
            display: "flex",
            fontSize: titleSize(post.title, format),
            fontWeight: 800,
            lineHeight: 1.12,
            letterSpacing: -1.5,
          }}
        >
          {post.title}
        </div>
      </div>

      {/* Merak uyandıran giriş metni (yoksa yazının özeti) */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 28,
          marginBottom: isStory ? 80 : 56,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: isStory ? 40 : 36,
            fontWeight: 500,
            lineHeight: 1.45,
            color: colors.text,
          }}
        >
          {wholeSentences(post.hook ?? post.description)}
        </div>
        <div style={{ display: "flex", fontSize: isStory ? 32 : 29, fontWeight: 700, color: colors.accent }}>
          Ayrıntılar blog yazısında →
        </div>
      </div>

      {/* Alt bilgi: kaynak ve adres */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          fontSize: 25,
          fontWeight: 500,
          color: colors.footer,
        }}
      >
        <div style={{ display: "flex" }}>{source ? `Kaynak: ${source}` : "Genel bilgilendirme"}</div>
        <div style={{ display: "flex", fontWeight: 700, color: colors.title }}>
          soraldanismanlik.com/blog
        </div>
      </div>
    </div>
  );
}

export async function renderCardJpeg(post: BlogPostMeta, format: CardFormat, theme: CardTheme = "blue") {
  const { width, height } = CARD_SIZES[format];
  const png = await new ImageResponse(<Card post={post} format={format} theme={theme} />, {
    width,
    height,
    fonts: assets().fonts,
  }).arrayBuffer();
  return sharp(Buffer.from(png)).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
