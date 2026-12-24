"use client";

import React from "react";
import { useReducedMotion } from "motion/react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { hoursLabel } from "@/lib/analytics";
import type { Bucket } from "@/lib/analytics";
import { DataTable } from "./ChartCard";

export type Measure = "count" | "minutes";
export type Compare = { label: string; nowLabel: string; buckets: Bucket[] };

const value = (b: Bucket | undefined, m: Measure) => (b ? (m === "count" ? b.count : b.minutes / 60) : 0);
const show = (b: Bucket | undefined, m: Measure) => (!b ? "–" : m === "count" ? `${b.count} kegiatan` : `${hoursLabel(b.minutes)} jam`);

/**
 * Columns per day / week / month. One measure at a time (never two axes); the
 * optional comparison is the same measure for the previous period, in grey.
 * Clicking a column opens those days in the journal.
 */
export function TrendChart({ data, measure, compare, height = 240, onPick }: {
  data: Bucket[]; measure: Measure; compare?: Compare | null; height?: number; onPick?: (b: Bucket) => void;
}) {
  const still = useReducedMotion();
  const rows = data.map((b, i) => ({ i, label: b.label, now: value(b, measure), before: value(compare?.buckets[i], measure) }));
  return (
    <div>
      {compare && (
        <ul className="m-0 mb-3 flex list-none gap-4 p-0 text-xs text-text-2">
          <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-accent" />{compare.nowLabel}</li>
          <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-[var(--chart-muted)]" />{compare.label}</li>
        </ul>
      )}
      <div aria-hidden style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <BarChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%" accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--chart-grid)" }} tick={{ fill: "var(--text-3)", fontSize: 11 }} tickMargin={8} minTickGap={10} interval="equidistantPreserveStart" />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fill: "var(--text-3)", fontSize: 11 }} tickCount={5} />
            <Tooltip
              cursor={{ fill: "var(--fill)" }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const i = active ? (payload?.[0]?.payload as { i: number } | undefined)?.i : undefined;
                if (i === undefined) return null;
                const prev = compare?.buckets[i];
                return (
                  <div className="rounded-control border border-sep-2 bg-surface px-3 py-2 text-xs shadow-pop">
                    <p className="m-0 mb-1 font-medium text-text first-letter:uppercase">{data[i].full}</p>
                    <p className="m-0 text-text-2"><span className="font-semibold text-text">{show(data[i], measure)}</span></p>
                    {compare && <p className="m-0 mt-0.5 text-text-3">{prev ? `${prev.full}: ${show(prev, measure)}` : "Tidak ada pembanding"}</p>}
                  </div>
                );
              }}
            />
            {compare && <Bar dataKey="before" fill="var(--chart-muted)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={!still} animationDuration={450} />}
            <Bar
              dataKey="now"
              fill="var(--accent)"
              radius={[4, 4, 0, 0]}
              maxBarSize={compare ? 18 : 24}
              isAnimationActive={!still}
              animationDuration={450}
              className={onPick && "cursor-pointer"}
              onClick={(_, i) => onPick && data[i] && onPick(data[i])}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function TrendTable({ data, compare }: { data: Bucket[]; compare?: Compare | null }) {
  return (
    <DataTable
      caption="Kegiatan dan jam per waktu"
      head={[
        { label: "Waktu" },
        { label: "Kegiatan", num: true },
        { label: "Jam", num: true },
        ...(compare ? [{ label: `Kegiatan, ${compare.label.toLowerCase()}`, num: true }, { label: `Jam, ${compare.label.toLowerCase()}`, num: true }] : []),
      ]}
      rows={data.map((b, i) => {
        const prev = compare?.buckets[i];
        return {
          key: b.key,
          cells: [
            <span key="l" className="inline-block first-letter:uppercase">{b.full}</span>,
            b.count,
            hoursLabel(b.minutes),
            ...(compare ? [prev ? prev.count : "–", prev ? hoursLabel(prev.minutes) : "–"] : []),
          ],
        };
      })}
    />
  );
}
