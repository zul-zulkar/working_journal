import { comparisonRanges, hoursLabel, pctChange, summarize } from "@/lib/analytics";
import type { DateRange, RangePreset, RangeState, Summary } from "@/lib/analytics";
import type { Activity } from "@/lib/types";
import type { Delta } from "./Kpi";

const BEFORE: Partial<Record<RangePreset, string>> = {
  week: "dari minggu lalu", month: "dari bulan lalu", "last-month": "dari bulan sebelumnya", year: "dari tahun lalu", "90": "dari 90 hari sebelumnya",
};

export type Metrics = {
  sum: Summary;
  /** null when the previous period holds nothing to compare with. */
  before: DateRange | null;
  delta: Record<"count" | "minutes" | "avg", Delta>;
};

/** Headline numbers of a range and how they moved against the previous one. */
export function metrics(acts: Activity[], r: RangeState): Metrics {
  const sum = summarize(acts, r);
  const cmp = comparisonRanges(r);
  const prev = summarize(acts, cmp.before);
  if (r.preset === "all" || !prev.count) return { sum, before: null, delta: { count: null, minutes: null, avg: null } };
  const now = cmp.partial ? summarize(acts, cmp.now) : sum;
  const note = BEFORE[r.preset] || "dari periode sebelumnya";
  const d = (a: number, b: number, label: string): Delta => ({ pct: pctChange(a, b), before: label, note });
  return {
    sum,
    before: cmp.before,
    delta: {
      count: d(now.count, prev.count, `${prev.count} kegiatan`),
      minutes: prev.minutes ? d(now.minutes, prev.minutes, `${hoursLabel(prev.minutes)} jam`) : null,
      avg: prev.avgMinutes && now.avgMinutes ? d(now.avgMinutes, prev.avgMinutes, `${hoursLabel(prev.avgMinutes)} jam`) : null,
    },
  };
}

export const int = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
/** Average length reads better as hours:minutes than as "1,8 jam". */
export const hhmm = (min: number) => {
  const t = Math.round(min);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
