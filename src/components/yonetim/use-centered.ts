import { useEffect, useRef } from "react";

/** Seçili ayı yatay şeridin ortasına getirir; sayfanın kendisini asla kaydırmaz. */
export function useCentered<Element extends HTMLElement>(selected: string) {
  const ref = useRef<Element>(null);
  useEffect(() => {
    const strip = ref.current;
    if (!strip) {
      return;
    }
    // Gizliyken ölçülemez; şerit yeniden görününce de ortalanır.
    const observer = new ResizeObserver(() => {
      const item = strip.querySelector<HTMLElement>("[data-selected=true]");
      if (item && strip.clientWidth) {
        const left = item.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
        strip.scrollTo({ left: left - (strip.clientWidth - item.offsetWidth) / 2 });
      }
    });
    observer.observe(strip);
    return () => observer.disconnect();
  }, [selected]);
  return ref;
}
