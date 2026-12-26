import { useEffect, useRef } from "react";

/** Seçili ayı yatay şeridin ortasına getirir; sayfanın kendisini asla kaydırmaz. */
export function useCentered<Element extends HTMLElement>(selected: string) {
  const ref = useRef<Element>(null);
  useEffect(() => {
    const strip = ref.current;
    const item = strip?.querySelector<HTMLElement>("[data-selected=true]");
    if (strip && item) {
      const left = item.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
      strip.scrollTo({ left: left - (strip.clientWidth - item.offsetWidth) / 2 });
    }
  }, [selected]);
  return ref;
}
