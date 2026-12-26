"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * Ekrana sığmayan tablonun üstüne tutup çekilen bir kaydırma çubuğu koyar; tablo sığıyorsa çubuk görünmez.
 * Aşağı inince çubuk ekranın üstünde kalır, sağdaki sütunlar için tablonun sonuna gitmek gerekmez.
 */
export default function TableScroll({ className = "overflow-x-auto", children }: {
  /** Tabloyu kaydıran kutunun sınıfları; yana kaydırmayı açık tutmalı. */
  className?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  /** Tutulan noktanın, tutamağın sol kenarına uzaklığı. */
  const grip = useRef<number | null>(null);
  const [size, setSize] = useState({ view: 0, full: 0, left: 0 });

  const measure = useCallback(() => {
    const element = box.current;
    if (element) {
      const { clientWidth: view, scrollWidth: full, scrollLeft: left } = element;
      setSize((old) => (old.view === view && old.full === full && old.left === left ? old : { view, full, left }));
    }
  }, []);

  useEffect(() => {
    const element = box.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) {
      observer.observe(child);
    }
    return () => observer.disconnect();
  }, [measure]);

  const range = size.full - size.view;
  const ratio = size.full ? size.view / size.full : 1;

  function drag(clientX: number) {
    const bar = track.current?.getBoundingClientRect();
    if (bar && box.current && grip.current !== null) {
      const free = bar.width * (1 - ratio);
      box.current.scrollTo({ left: ((clientX - bar.left - grip.current) / free) * range, behavior: "instant" });
    }
  }

  return (
    <>
      {range > 1 ? (
        <div className="sticky top-[118px] z-[15] border-b border-slate-300 bg-slate-100 px-2 lg:top-0 print:hidden">
          <div
            ref={track}
            role="scrollbar"
            tabIndex={0}
            aria-label="Tabloyu sağa sola kaydır"
            aria-controls={id}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((size.left / range) * 100)}
            onPointerDown={(event) => {
              const bar = event.currentTarget.getBoundingClientRect();
              const start = (size.left / size.full) * bar.width;
              const width = ratio * bar.width;
              const at = event.clientX - bar.left;
              // Boş yere basılınca tutamak oraya gelir.
              grip.current = at >= start && at <= start + width ? at - start : width / 2;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag(event.clientX);
            }}
            onPointerMove={(event) => drag(event.clientX)}
            onPointerUp={() => { grip.current = null; }}
            onPointerCancel={() => { grip.current = null; }}
            onKeyDown={(event) => {
              const step = { ArrowLeft: -80, ArrowRight: 80, Home: -range, End: range }[event.key];
              if (step) {
                event.preventDefault();
                box.current?.scrollBy({ left: step, behavior: "instant" });
              }
            }}
            className="group relative h-7 cursor-grab touch-none select-none rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#21579f] active:cursor-grabbing"
          >
            <span aria-hidden className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 rounded-full bg-slate-300" />
            <span
              aria-hidden
              className="absolute top-1/2 h-3 -translate-y-1/2 rounded-full bg-[#21579f] transition-colors group-hover:bg-[#1a4785]"
              style={{ left: `${(size.left / size.full) * 100}%`, width: `${ratio * 100}%` }}
            />
          </div>
        </div>
      ) : null}
      <div ref={box} id={id} onScroll={measure} className={className}>{children}</div>
    </>
  );
}
