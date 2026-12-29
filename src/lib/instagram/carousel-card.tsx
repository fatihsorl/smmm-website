import { ImageResponse } from "next/og";
import sharp from "sharp";
import { assets, CARD_SIZES, THEMES, type CardTheme } from "./card";
import type { Carousel, CarouselSlide } from "./carousel";

/** Kaydırmalı gönderinin görselleri (1080×1350). Kapak bir renkte, iç sayfalar öbür renkte. */

const EXTRA = {
  blue: { accent: "#7db1f7", line: "rgba(255,255,255,0.22)", box: "rgba(255,255,255,0.10)", strong: "#ffffff", strongText: "#0f2747", strongLabel: "#21579f" },
  white: { accent: "#21579f", line: "#d5dfea", box: "#e8f0f9", strong: "#12285a", strongText: "#ffffff", strongLabel: "#8dbcfa" },
} satisfies Record<CardTheme, Record<string, string>>;

const column = { display: "flex", flexDirection: "column" } as const;

function Slide({ slide, index, total, theme }: { slide: CarouselSlide; index: number; total: number; theme: CardTheme }) {
  const colors = { ...THEMES[theme], ...EXTRA[theme] };
  const cover = index === 0;
  const ring = (offset: number, size: number, color: string) => (
    <div style={{ position: "absolute", top: offset, right: offset, width: size, height: size, borderRadius: 9999, border: `2px solid ${color}`, display: "flex" }} />
  );

  return (
    <div
      style={{
        ...column,
        width: "100%",
        height: "100%",
        position: "relative",
        padding: "72px 80px",
        fontFamily: "Inter",
        fontWeight: 500,
        color: colors.title,
        backgroundColor: colors.background,
        backgroundImage: colors.gradient,
      }}
    >
      {ring(-220, 640, colors.outerRing)}
      {ring(-120, 440, colors.innerRing)}

      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        <div style={{ display: "flex", width: 92, height: 92, borderRadius: 22, backgroundColor: "#ffffff", border: `2px solid ${colors.logoBorder}`, alignItems: "center", justifyContent: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assets().logo} width={70} height={70} alt="" />
        </div>
        <div style={column}>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.5 }}>Soral Danışmanlık</div>
          <div style={{ fontSize: 24, color: colors.subtle }}>Mali Müşavirlik</div>
        </div>
      </div>

      {cover ? (
        <div style={{ ...column, flexGrow: 1, justifyContent: "center" }}>
          <div style={{ display: "flex", width: 120, height: 10, borderRadius: 9999, backgroundColor: colors.accent, marginBottom: 52 }} />
          <div style={{ display: "block", fontSize: slide.title.length > 45 ? 92 : 110, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2.8, textWrap: "balance" }}>
            {slide.title}
          </div>
          {slide.text && (
            <div style={{ display: "block", marginTop: 44, fontSize: 44, lineHeight: 1.42, color: colors.text }}>{slide.text}</div>
          )}
        </div>
      ) : (
        <div style={{ ...column, flexGrow: 1 }}>
          <div style={{ display: "block", marginTop: 84, fontSize: 75, fontWeight: 800, lineHeight: 1.12, letterSpacing: -1.9, textWrap: "balance" }}>
            {slide.title}
          </div>
          <div style={{ ...column, flexGrow: 1, justifyContent: "center" }}>
            {slide.big && (
              <div style={{ display: "flex", fontSize: slide.big.length > 6 ? 168 : slide.big.length > 4 ? 240 : 270, fontWeight: 800, lineHeight: 1, letterSpacing: -6, color: colors.accent }}>{slide.big}</div>
            )}
            {slide.text && (
              <div style={{ display: "block", marginTop: slide.big ? 40 : 0, fontSize: 50, lineHeight: 1.4 }}>{slide.text}</div>
            )}
            {slide.list && (
              <div style={column}>
                {slide.list.map((item, i) => (
                  <div key={item.title} style={{ ...column, padding: "36px 0", borderTop: i ? `3px solid ${colors.line}` : "none" }}>
                    <div style={{ display: "block", fontSize: 46, fontWeight: 700, lineHeight: 1.25 }}>{item.title}</div>
                    {item.text && (
                      <div style={{ display: "block", marginTop: 12, fontSize: 38, lineHeight: 1.42, color: colors.subtle }}>{item.text}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {slide.compare && (
              <div style={{ display: "flex", gap: 30 }}>
                {slide.compare.map((box) => (
                  <div
                    key={box.label}
                    style={{ ...column, flex: 1, padding: "46px 40px", borderRadius: 28, backgroundColor: box.strong ? colors.strong : colors.box, color: box.strong ? colors.strongText : colors.title }}
                  >
                    <div style={{ display: "block", marginBottom: 24, fontSize: 32, fontWeight: 700, lineHeight: 1.35, color: box.strong ? colors.strongLabel : colors.accent }}>{box.label}</div>
                    {box.title && (
                      <div style={{ display: "block", marginBottom: 20, fontSize: 50, fontWeight: 700, lineHeight: 1.2 }}>{box.title}</div>
                    )}
                    {box.lines.map((line) => (
                      <div key={line} style={{ display: "block", marginBottom: 12, fontSize: 39, lineHeight: 1.35 }}>{line}</div>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {slide.note && (
              <div style={{ display: "block", marginTop: 48, paddingTop: 38, borderTop: `3px solid ${colors.line}`, fontSize: 37, lineHeight: 1.45, color: colors.subtle }}>{slide.note}</div>
            )}
          </div>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 30, color: colors.footer }}>
        <div style={{ display: "flex", ...(cover ? { fontSize: 36, fontWeight: 700, color: colors.accent } : {}) }}>
          {cover ? "Kaydırın →" : index === total - 1 ? "Kaydedin, gerektiğinde bakın" : "Genel bilgilendirme"}
        </div>
        <div style={{ display: "flex", fontWeight: 700, color: colors.title }}>{`${index + 1} / ${total}`}</div>
      </div>
    </div>
  );
}

export async function renderCarouselJpegs(carousel: Carousel, coverTheme: CardTheme) {
  const innerTheme: CardTheme = coverTheme === "blue" ? "white" : "blue";
  const total = carousel.slides.length;
  const images: Buffer[] = [];
  for (const [index, slide] of carousel.slides.entries()) {
    const png = await new ImageResponse(
      <Slide slide={slide} index={index} total={total} theme={index ? innerTheme : coverTheme} />,
      { ...CARD_SIZES.post, fonts: assets().fonts },
    ).arrayBuffer();
    images.push(await sharp(Buffer.from(png)).jpeg({ quality: 90, mozjpeg: true }).toBuffer());
  }
  return images;
}
