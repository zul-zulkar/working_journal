"use client";

import React, { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { animate, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cx } from "../ui/primitives";

/** Counts up to the value once it appears, and from the old value on change. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null);
  const at = useRef(0);
  const still = useReducedMotion();
  const fmt = useRef(format);
  fmt.current = format;
  useEffect(() => {
    const set = (n: number) => {
      at.current = n;
      if (el.current) el.current.textContent = fmt.current(n);
    };
    if (still || document.hidden) return set(value);
    const run = animate(at.current, value, { duration: 0.7, ease: [0.22, 1, 0.36, 1], onUpdate: set });
    return () => {
      run.stop();
      set(value);
    };
  }, [value, still]);
  // Screen readers and no-JS get the final value straight away.
  return (
    <>
      <span ref={el} aria-hidden>{format(value)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

export type Delta = { pct: number | null; before: string; note: string } | null;

export function Kpi({ i, label, value, format, unit, delta, children }: {
  /** Position in the row, for the staggered entrance. */
  i: number; label: string; value: number; format: (n: number) => string; unit?: string; delta?: Delta; children?: ReactNode;
}) {
  const p = delta?.pct ?? null;
  const Icon = !p ? Minus : p > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <m.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="flex min-w-0 flex-col rounded-card border border-sep bg-surface p-4 shadow-card md:p-5"
    >
      <h2 className="m-0 text-sm font-medium text-text-2">{label}</h2>
      <p className="m-0 mt-2 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tracking-[-0.02em] text-text"><CountUp value={value} format={format} /></span>
        {unit && <span className="text-sm text-text-3">{unit}</span>}
      </p>
      <div className="mt-2 min-h-4 text-xs text-text-3">
        {delta && (
          // Neutral on purpose: more hours is not "good", nor fewer "bad".
          <p className="m-0 flex flex-wrap items-center gap-x-1" title={`${delta.note}: ${delta.before}`}>
            <Icon aria-hidden className={cx("h-3.5 w-3.5", p ? "text-text-2" : "text-text-3")} />
            <span className="font-medium text-text-2">{p === null ? "baru" : p === 0 ? "tetap" : `${Math.abs(p)}% ${p > 0 ? "lebih banyak" : "lebih sedikit"}`}</span>
            <span>{delta.note}</span>
          </p>
        )}
        {children}
      </div>
    </m.section>
  );
}
