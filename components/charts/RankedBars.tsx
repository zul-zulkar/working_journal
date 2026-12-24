"use client";

import React from "react";
import * as m from "motion/react-m";
import { hoursLabel } from "@/lib/analytics";
import type { CatRow } from "@/lib/analytics";
import { Dot, cx } from "../ui/primitives";
import { DataTable } from "./ChartCard";
import type { Measure } from "./TrendChart";

const pct = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 0 });

/**
 * Rencana Kinerja by size. One hue for magnitude; the user's own colour only
 * tags identity (two RK may share a colour, and names are long, so the name is
 * written out above each bar).
 */
export function RankedBars({ rows, by, onPick }: { rows: CatRow[]; by: Measure; onPick: (id: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => r[by]));
  const total = rows.reduce((t, r) => t + r[by], 0) || 1;
  return (
    <ol className="m-0 list-none space-y-1 p-0">
      {rows.map((r, i) => {
        const folded = !r.id;
        const body = (
          <>
            <span className="flex items-baseline gap-2">
              <Dot color={r.color} className="translate-y-[-1px]" />
              <span className={cx("min-w-0 flex-1 truncate text-sm", folded ? "text-text-2" : "text-text")}>{r.name}</span>
              <span className="text-sm font-medium tabular-nums text-text">{by === "count" ? r.count : `${hoursLabel(r.minutes)} jam`}</span>
              <span className="w-9 text-right text-xs tabular-nums text-text-3">{pct.format(r[by] / total)}</span>
            </span>
            <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-[4px] bg-fill">
              <m.span
                className={cx("block h-full origin-left rounded-[4px]", folded ? "bg-[var(--chart-muted)]" : "bg-accent")}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.45, delay: Math.min(i, 8) * 0.03, ease: [0.22, 1, 0.36, 1] }}
                style={{ width: `${Math.max(1.5, (r[by] / max) * 100)}%` }}
              />
            </span>
          </>
        );
        return (
          <li key={r.id || "folded"}>
            {folded ? (
              <div className="px-2 py-1.5">{body}</div>
            ) : (
              <button type="button" title={`${r.name} — lihat di jurnal`} onClick={() => onPick(r.id)} className="jkk-noscale block w-full cursor-pointer rounded-control px-2 py-1.5 text-left hover:bg-fill">
                {body}
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function RankedTable({ rows }: { rows: CatRow[] }) {
  return (
    <DataTable
      caption="Kegiatan dan jam per rencana kinerja"
      head={[{ label: "Rencana kinerja" }, { label: "Kegiatan", num: true }, { label: "Jam", num: true }, { label: "Porsi", num: true }]}
      rows={rows.map((r) => ({
        key: r.id,
        cells: [<span key="n" className="[overflow-wrap:anywhere]">{r.name}</span>, r.count, hoursLabel(r.minutes), pct.format(r.share)],
      }))}
      maxHeight={360}
    />
  );
}
