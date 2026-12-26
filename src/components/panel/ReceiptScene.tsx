"use client";

import { motion } from "framer-motion";

const LINES = [
  ["MOTORİN", "1.050,50"],
  ["KÖPRÜ GEÇİŞ", "200,00"],
];

const FACTS = [
  { label: "Satıcı", value: "Örnek Petrol", className: "left-[46%] top-3" },
  { label: "Tarih", value: "22.12.2026", className: "left-[54%] top-[5.75rem]" },
  { label: "Tutar", value: "1.250,50 TL", className: "left-[48%] top-[10.75rem]" },
];

/** Giriş ekranındaki örnek: fiş taranır, bilgileri yanına düşer. */
export default function ReceiptScene() {
  return (
    <div aria-hidden className="relative mt-10 h-64 w-full max-w-md">
      <motion.div
        initial={{ opacity: 0, y: 60, rotate: -14 }}
        animate={{ opacity: 1, y: 0, rotate: -5 }}
        transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.15 }}
        className="absolute left-2 top-0 w-48 drop-shadow-2xl"
      >
        <div
          className="relative overflow-hidden bg-white px-4 pb-7 pt-5 text-[#102033]"
          style={{
            clipPath:
              "polygon(0 0,100% 0,100% 96%,95% 100%,90% 96%,85% 100%,80% 96%,75% 100%,70% 96%,65% 100%,60% 96%,55% 100%,50% 96%,45% 100%,40% 96%,35% 100%,30% 96%,25% 100%,20% 96%,15% 100%,10% 96%,5% 100%,0 96%)",
          }}
        >
          <p className="text-center text-xs font-bold">ÖRNEK PETROL</p>
          <p className="mt-0.5 text-center text-[10px] text-slate-500">22.12.2026 · Fiş 0047</p>
          <div className="mt-4 space-y-2 border-y border-dashed border-slate-300 py-3 text-[11px]">
            {LINES.map(([name, price]) => (
              <p key={name} className="flex justify-between">
                <span>{name}</span>
                <span className="tabular-nums">{price}</span>
              </p>
            ))}
          </div>
          <p className="mt-3 flex justify-between text-sm font-bold">
            <span>TOPLAM</span>
            <span className="tabular-nums">1.250,50</span>
          </p>
          <div className="mt-4 flex h-7 items-stretch justify-center gap-[3px]">
            {[2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2].map((width, index) => (
              <span key={index} className="bg-[#102033]" style={{ width }} />
            ))}
          </div>
          <motion.span
            initial={{ y: -70 }}
            animate={{ y: 260 }}
            transition={{ duration: 1.7, delay: 0.8, ease: "easeInOut", repeat: Infinity, repeatDelay: 4.5 }}
            className="absolute inset-x-0 top-0 h-16 border-b-2 border-sky-400 bg-gradient-to-b from-transparent to-sky-300/40"
          />
        </div>
      </motion.div>
      {FACTS.map((fact, index) => (
        <motion.div
          key={fact.label}
          initial={{ opacity: 0, x: -48, scale: 0.8 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 20, delay: 1.2 + index * 0.35 }}
          className={`absolute rounded-2xl bg-white px-4 py-2.5 text-[#102033] shadow-xl shadow-black/25 ${fact.className}`}
        >
          <p className="text-xs text-slate-500">{fact.label}</p>
          <p className="text-sm font-semibold tabular-nums">{fact.value}</p>
        </motion.div>
      ))}
    </div>
  );
}
