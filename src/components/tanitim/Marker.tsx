"use client";

import { motion, MotionConfig } from "framer-motion";

/** Panel sitesinin işareti: fosforlu kalem çizgisi. "on" kalkınca çizgi silinir. */
export default function Marker({ on = true, delay = 0, children }: { on?: boolean; delay?: number; children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user"><span className="relative isolate inline-block px-1.5">
      <motion.span
        aria-hidden
        initial={{ scaleX: 0 }}
        animate={{ scaleX: on ? 1 : 0 }}
        transition={{ duration: 0.35, delay, ease: "easeOut" }}
        className="absolute inset-x-0 inset-y-[0.12em] -z-10 origin-left -rotate-[0.4deg] bg-[#ffe14d]"
        style={{ borderRadius: "3px 10px 4px 8px / 10px 3px 9px 4px" }}
      />
      {children}
    </span></MotionConfig>
  );
}
