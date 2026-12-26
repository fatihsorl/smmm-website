"use client";

import { MotionConfig } from "framer-motion";

/** Cihazında "hareketi azalt" açık olanlarda kayma ve büyüme animasyonlarını kapatır. */
export default function PanelMotion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
