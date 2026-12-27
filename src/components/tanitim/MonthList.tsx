"use client";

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

/** Beyanname takibini denetir: listede işaretlenen her beyanname başlıktaki sayıyı düşürür. */
export default function MonthList() {
  const [done, setDone] = useState(START);
  const left = done.filter((item) => !item).length;

  function toggle(index: number) {
    setDone((current) => current.map((item, at) => (at === index ? !item : item)));
  }

  return (
      <section className="bg-[#edf2f8]">
        <div className="mx-auto grid max-w-6xl gap-x-20 gap-y-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:py-32">
        <div>
          <h2 aria-live="polite" className="max-w-[12ch] text-[clamp(2.1rem,4.6vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">
            {left ? `Bu ay ${left} beyanname kaldı.` : "Bu ay beyanname kalmadı."}
          </h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-[#46566b]">
            Kimin hangi beyannamesi bekliyor, listede sarı durur. Verileni işaretlersiniz, kalan sayı düşer.
          </p>
        </div>

        <div>
          <ul className="border-t border-[#c9d4e1]">
            {ROWS.map((row, index) => (
              <li key={row.name} className="border-b border-[#c9d4e1]">
                <button
                  type="button"
                  aria-pressed={done[index]}
                  onClick={() => toggle(index)}
                  className="flex w-full items-center gap-4 py-3.5 text-left text-xl sm:text-2xl"
                >
                  <span className={`-ml-1.5 flex-1 font-semibold tracking-tight transition-colors ${done[index] ? "text-[#46566b]" : ""}`}>
                    <Marker on={!done[index]}>{row.name}</Marker>
                  </span>
                  <span className="text-base text-[#46566b]">{row.kind}</span>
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
          <p className="mt-4 text-[#46566b]">
            {left ? "Bir satıra dokunup deneyin." : (
              <button type="button" onClick={() => setDone(START)} className="font-semibold text-[#2058a0] underline underline-offset-4">Listeyi baştan başlatın</button>
            )}
          </p>
        </div>
        </div>
      </section>
  );
}
