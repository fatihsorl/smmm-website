"use client";

import type { IconType } from "react-icons";
import {
  LuBedDouble,
  LuCar,
  LuCircleParking,
  LuEllipsis,
  LuHandCoins,
  LuPackage,
  LuSearchCheck,
  LuStamp,
  LuUtensils,
} from "react-icons/lu";
import type { Entry } from "@/lib/masraf-store";

export const CATEGORIES: Array<{ name: string; icon: IconType }> = [
  { name: "Yol / yakıt", icon: LuCar },
  { name: "Otopark / köprü", icon: LuCircleParking },
  { name: "Konaklama", icon: LuBedDouble },
  { name: "Yemek", icon: LuUtensils },
  { name: "Harç / noter", icon: LuStamp },
  { name: "Posta / kargo", icon: LuPackage },
  { name: "Bilirkişi / keşif", icon: LuSearchCheck },
  { name: "Diğer", icon: LuEllipsis },
];

export function EntryIcon({ entry }: { entry: Entry }) {
  const paid = entry.type === "odeme";
  const Icon = paid
    ? LuHandCoins
    : (CATEGORIES.find((category) => category.name === entry.category)?.icon ?? LuEllipsis);
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
        paid ? "bg-emerald-50 text-emerald-700" : "bg-[#21579f]/10 text-[#21579f]"
      }`}
    >
      <Icon className="h-5 w-5" aria-hidden />
    </span>
  );
}

const AVATAR_TONES = [
  "bg-sky-100 text-sky-800",
  "bg-amber-100 text-amber-900",
  "bg-emerald-100 text-emerald-800",
  "bg-rose-100 text-rose-800",
  "bg-indigo-100 text-indigo-800",
];

/** Baş harfler; renk addan geldiği için aynı müvekkil hep aynı renkte görünür. */
export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  const words = name.trim().split(/\s+/);
  const initials = words.slice(0, 2).map((word) => [...word][0]).join("").toLocaleUpperCase("tr");
  const sum = [...name].reduce((total, letter) => total + (letter.codePointAt(0) ?? 0), 0);
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-2xl font-semibold ${
        large ? "h-14 w-14 text-lg" : "h-11 w-11 text-sm"
      } ${AVATAR_TONES[sum % AVATAR_TONES.length]}`}
    >
      {initials}
    </span>
  );
}
