"use client";

import { MotionConfig } from "framer-motion";
import Link from "next/link";
import { useState } from "react";
import Marker from "@/components/tanitim/Marker";

/** Uydurma mükellefler; demodakilerle aynı adlar. */
const ROWS = [
  { name: "Örnek Gıda", kind: "KDV 1", done: true },
  { name: "Örnek Lojistik", kind: "Muhtasar", done: false },
  { name: "Örnek Kafe", kind: "KDV 1", done: false },
  { name: "Örnek Eczane", kind: "Muhtasar", done: true },
  { name: "Örnek Tekstil", kind: "SGK", done: false },
  { name: "Örnek İnşaat", kind: "KDV 2", done: false },
];
const START = ROWS.map((row) => row.done);

/** Sayfanın açılışı: listede işaretlenen her beyanname başlıktaki sayıyı düşürür. */
export default function MonthList() {
  const [done, setDone] = useState(START);
  const [touched, setTouched] = useState(false);
  const left = done.filter((item) => !item).length;

  function toggle(index: number) {
    setTouched(true);
    setDone((current) => current.map((item, at) => (at === index ? !item : item)));
  }

  return (
    <MotionConfig reducedMotion="user">
      <section className="mx-auto grid max-w-6xl gap-x-20 gap-y-12 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:pb-32 lg:pt-20">
        <div>
          <h1 aria-live="polite" className="max-w-[11ch] text-[clamp(2.75rem,7vw,5.25rem)] font-bold leading-[1] tracking-[-0.035em]">
            {left ? `Bu ay ${left} beyanname kaldı.` : "Bu ay beyanname kalmadı."}
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-[#46566b]">
            Mali müşavirler için panel. Kimin beyannamesi bekliyor, kim ücretini ödemedi, tek yerden görürsünüz.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link href="/demo" prefetch={false} className="rounded-full bg-[#2058a0] px-7 py-4 font-semibold text-white transition-colors hover:bg-[#17427a]">
              Demoyu açın
            </Link>
            <a href="#iste" className="font-semibold text-[#2058a0] underline underline-offset-[6px]">Ofisim için isteyin</a>
          </div>
        </div>

        <div>
          <ul className="border-t border-[#d5dde7]">
            {ROWS.map((row, index) => (
              <li key={row.name} className="border-b border-[#d5dde7]">
                <button
                  type="button"
                  aria-pressed={done[index]}
                  onClick={() => toggle(index)}
                  className="flex w-full items-center gap-4 py-3.5 text-left text-xl sm:text-2xl"
                >
                  <span className={`-ml-1.5 flex-1 font-semibold tracking-tight transition-colors ${done[index] ? "text-[#5c6b7e]" : ""}`}>
                    <Marker on={!done[index]} delay={touched ? 0 : 0.3 + index * 0.12}>{row.name}</Marker>
                  </span>
                  <span className="text-base text-[#5c6b7e]">{row.kind}</span>
                  <span
                    aria-hidden
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${done[index] ? "border-[#157a4a] bg-[#157a4a] text-white" : "border-[#14202e] bg-white text-transparent"}`}
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[#5c6b7e]">
            {left ? "Onaylanan beyannameye dokunun, sayı düşsün." : (
              <button type="button" onClick={() => setDone(START)} className="font-semibold text-[#2058a0] underline underline-offset-4">Listeyi baştan başlatın</button>
            )}
          </p>
        </div>
      </section>
    </MotionConfig>
  );
}
