import type { Activity, Category, Group } from "./types";
import { fmt, fmtDay, parseD, rangeLabel, timeToMinutes, toISO, todayISO } from "./format";

// Dashboard / Laporan metrics. Everything here is computed from the journal
// itself; nothing is estimated for activities that carry no time.
//
// How hours are counted:
//  • only activities with BOTH times and end > start ("valid time") count;
//  • an activity spanning several days repeats its hours on each day — the same
//    reading the day timeline has always used when it draws the block daily;
//  • activities reaching outside the range contribute only their days inside it.

export type DateRange = { from: string; to: string };

export const NO_CATEGORY = { id: "none", name: "Tanpa Kategori", color: "#8e8e93" };

const DAY = 86400000;

export function addDays(iso: string, n: number): string {
  const d = parseD(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Inclusive day count (rounded, so a DST change never costs a day). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseD(to).getTime() - parseD(from).getTime()) / DAY) + 1;
}

/** Monday of the week holding `iso`. */
export function weekStart(iso: string): string {
  return addDays(iso, -((parseD(iso).getDay() + 6) % 7));
}

/** Minutes the activity takes on each of its days; 0 without a valid time. */
export function minutesPerDay(a: Pick<Activity, "startTime" | "endTime">): number {
  if (!a.startTime || !a.endTime) return 0;
  return Math.max(0, timeToMinutes(a.endTime) - timeToMinutes(a.startTime));
}

export function hasValidTime(a: Pick<Activity, "startTime" | "endTime">): boolean {
  return minutesPerDay(a) > 0;
}

export function totalMinutes(a: Activity): number {
  const m = minutesPerDay(a);
  return m ? m * Math.max(1, daysBetween(a.startDate, a.endDate || a.startDate)) : 0;
}

/** The part of the activity inside the range, or null if it lies outside. */
export function clip(a: Activity, r: DateRange): (DateRange & { days: number }) | null {
  const end = a.endDate && a.endDate > a.startDate ? a.endDate : a.startDate;
  if (end < r.from || a.startDate > r.to) return null;
  const from = a.startDate < r.from ? r.from : a.startDate;
  const to = end > r.to ? r.to : end;
  return { from, to, days: daysBetween(from, to) };
}

/** "7 jam 30 mnt" / "45 mnt" — for a single activity. */
export function durationLabel(min: number): string {
  if (!min) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return [h ? `${h} jam` : "", m ? `${m} mnt` : ""].filter(Boolean).join(" ");
}

/** Hours with at most one decimal, Indonesian formatting: 1.234,5 */
export function hoursLabel(min: number): string {
  const h = min / 60;
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: h >= 100 ? 0 : 1 }).format(h);
}

export type Summary = {
  count: number;
  minutes: number;
  /** Activity-days with a valid time — the denominator of avgMinutes. */
  sessions: number;
  avgMinutes: number;
  /** Activities with a valid time. */
  timed: number;
  /** Activities whose times are filled in but end at or before their start. */
  invalidTime: number;
  withEvidence: number;
  /** Has evidence AND a valid time. */
  complete: number;
  /** Distinct calendar days with at least one activity. */
  activeDays: number;
  days: number;
};

export function summarize(acts: Activity[], r: DateRange): Summary {
  const s: Summary = {
    count: 0, minutes: 0, sessions: 0, avgMinutes: 0, timed: 0, invalidTime: 0,
    withEvidence: 0, complete: 0, activeDays: 0, days: daysBetween(r.from, r.to),
  };
  const days = new Set<string>();
  for (const a of acts) {
    const c = clip(a, r);
    if (!c) continue;
    s.count++;
    for (let i = 0; i < c.days; i++) days.add(addDays(c.from, i));
    const m = minutesPerDay(a);
    const ev = (a.evidence || []).length > 0;
    if (m) {
      s.timed++;
      s.minutes += m * c.days;
      s.sessions += c.days;
    } else if (a.startTime && a.endTime) s.invalidTime++;
    if (ev) s.withEvidence++;
    if (ev && m) s.complete++;
  }
  s.activeDays = days.size;
  s.avgMinutes = s.sessions ? s.minutes / s.sessions : 0;
  return s;
}

export type Bucket = { key: string; label: string; full: string; from: string; to: string; count: number; minutes: number };
export type Grain = "day" | "week" | "month";

export const GRAIN_LABEL: Record<Grain, string> = { day: "per hari", week: "per minggu", month: "per bulan" };

/** Keeps a trend between a handful and ~31 columns whatever the range. */
export function grainFor(r: DateRange): Grain {
  const n = daysBetween(r.from, r.to);
  return n <= 31 ? "day" : n <= 184 ? "week" : "month";
}

/**
 * Activity count (by first day inside the range) and minutes (by the day they
 * fall on) per bucket. Counts therefore always add up to summarize().count, and
 * minutes to summarize().minutes.
 */
export function trend(acts: Activity[], r: DateRange, grain: Grain = grainFor(r)): Bucket[] {
  const keyOf = (iso: string) => (grain === "day" ? iso : grain === "week" ? weekStart(iso) : iso.slice(0, 7));
  const out: Bucket[] = [];
  const at = new Map<string, Bucket>();
  for (let d = r.from, i = 0; d <= r.to && i < 40000; d = addDays(d, 1), i++) {
    const key = keyOf(d);
    const b = at.get(key);
    if (b) {
      b.to = d;
      continue;
    }
    const nb = { key, label: "", full: "", from: d, to: d, count: 0, minutes: 0 };
    at.set(key, nb);
    out.push(nb);
  }
  const years = r.from.slice(0, 4) !== r.to.slice(0, 4);
  for (const b of out) {
    if (grain === "month") {
      b.label = fmt(b.from, years ? { month: "short", year: "2-digit" } : { month: "short" });
      b.full = fmt(b.from, { month: "long", year: "numeric" });
    } else {
      b.label = fmtDay(b.from);
      b.full = grain === "day" ? fmt(b.from, { weekday: "long", day: "numeric", month: "long" }) : rangeLabel(b.from, b.to);
    }
  }
  for (const a of acts) {
    const c = clip(a, r);
    if (!c) continue;
    at.get(keyOf(c.from))!.count++;
    const m = minutesPerDay(a);
    if (m) for (let i = 0; i < c.days; i++) at.get(keyOf(addDays(c.from, i)))!.minutes += m;
  }
  return out;
}

export type CatRow = {
  id: string; name: string; color: string;
  count: number; minutes: number; withEvidence: number; last: string;
  /** Share of the activity count, 0–1. */
  share: number;
};

export function byCategory(acts: Activity[], categories: Category[], r: DateRange): CatRow[] {
  const cats = new Map(categories.map((c) => [c.id, c]));
  const rows = new Map<string, CatRow>();
  let total = 0;
  for (const a of acts) {
    const c = clip(a, r);
    if (!c) continue;
    total++;
    const cat = cats.get(a.categoryId) || NO_CATEGORY;
    let row = rows.get(cat.id);
    if (!row) {
      row = { id: cat.id, name: cat.name || "Tanpa nama", color: cat.color, count: 0, minutes: 0, withEvidence: 0, last: "", share: 0 };
      rows.set(cat.id, row);
    }
    row.count++;
    row.minutes += minutesPerDay(a) * c.days;
    if ((a.evidence || []).length) row.withEvidence++;
    if (c.to > row.last) row.last = c.to;
  }
  const out = Array.from(rows.values());
  out.forEach((x) => (x.share = total ? x.count / total : 0));
  return out.sort((a, b) => b.count - a.count || b.minutes - a.minutes || a.name.localeCompare(b.name, "id"));
}

/** Keeps the largest `n` rows and folds the rest into one "lainnya" row. */
export function foldTail(rows: CatRow[], n: number, by: "count" | "minutes"): { rows: CatRow[]; folded: number } {
  const sorted = rows.filter((x) => x[by] > 0).sort((a, b) => b[by] - a[by]);
  // Folding a single row would only hide its name.
  if (sorted.length <= n + 1) return { rows: sorted, folded: 0 };
  const tail = sorted.slice(n);
  const sum = (k: "count" | "minutes" | "withEvidence" | "share") => tail.reduce((t, x) => t + x[k], 0);
  return {
    folded: tail.length,
    rows: [
      ...sorted.slice(0, n),
      {
        id: "", name: `${tail.length} rencana kinerja lainnya`, color: "var(--text-3)",
        count: sum("count"), minutes: sum("minutes"), withEvidence: sum("withEvidence"), share: sum("share"),
        last: tail.reduce((m, x) => (x.last > m ? x.last : m), ""),
      },
    ],
  };
}

/** Activities per weekday (Mon–Sun) × start hour; untimed ones are left out. */
export function weekdayHours(acts: Activity[], r: DateRange): { cells: number[][]; max: number; from: number; to: number; total: number } {
  const cells = Array.from({ length: 7 }, () => new Array(24).fill(0) as number[]);
  let max = 0;
  let lo = 24;
  let hi = -1;
  let total = 0;
  for (const a of acts) {
    const c = clip(a, r);
    if (!c || !a.startTime) continue;
    const h = Math.floor(timeToMinutes(a.startTime) / 60);
    for (let i = 0; i < c.days; i++) {
      const wd = (parseD(addDays(c.from, i)).getDay() + 6) % 7;
      max = Math.max(max, ++cells[wd][h]);
      total++;
    }
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  // Always show a working day, stretched only if something falls outside it.
  return { cells, max, from: Math.min(lo, 7), to: Math.max(hi, 17), total };
}

// ── Ranges ───────────────────────────────────────────────────────────────────

export type RangePreset = "week" | "month" | "last-month" | "90" | "period" | "year" | "all" | "custom";

export type RangeState = { preset: RangePreset } & DateRange;

export const PRESET_LABEL: Record<RangePreset, string> = {
  week: "Minggu ini",
  month: "Bulan ini",
  "last-month": "Bulan lalu",
  "90": "90 hari terakhir",
  period: "Periode berjalan",
  year: "Tahun ini",
  all: "Semua data",
  custom: "Rentang khusus",
};

export function currentGroup(groups: Group[], today = todayISO()): Group | undefined {
  return groups.find((g) => g.startDate <= today && today <= g.endDate);
}

/** Resolves a preset; "period" is null when no periode covers today. */
export function presetRange(p: RangePreset, acts: Activity[], groups: Group[], today = todayISO()): DateRange | null {
  const d = parseD(today);
  const y = d.getFullYear();
  const m = d.getMonth();
  switch (p) {
    case "week":
      return { from: weekStart(today), to: addDays(weekStart(today), 6) };
    case "month":
      return { from: toISO(new Date(y, m, 1)), to: toISO(new Date(y, m + 1, 0)) };
    case "last-month":
      return { from: toISO(new Date(y, m - 1, 1)), to: toISO(new Date(y, m, 0)) };
    case "90":
      return { from: addDays(today, -89), to: today };
    case "period": {
      const g = currentGroup(groups, today);
      return g ? { from: g.startDate, to: g.endDate } : null;
    }
    case "year":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "all": {
      if (!acts.length) return { from: today, to: today };
      let from = acts[0].startDate;
      let to = acts[0].endDate || acts[0].startDate;
      for (const a of acts) {
        if (a.startDate < from) from = a.startDate;
        if ((a.endDate || a.startDate) > to) to = a.endDate || a.startDate;
      }
      return { from, to };
    }
    default:
      return null;
  }
}

/** Whole calendar months / years step by calendar; anything else by length. */
export function previousRange(r: DateRange): DateRange {
  const a = parseD(r.from);
  const b = parseD(r.to);
  const wholeMonths = a.getDate() === 1 && addDays(r.to, 1).endsWith("-01");
  if (wholeMonths) {
    const n = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
    return { from: toISO(new Date(a.getFullYear(), a.getMonth() - n, 1)), to: toISO(new Date(a.getFullYear(), a.getMonth(), 0)) };
  }
  const n = daysBetween(r.from, r.to);
  return { from: addDays(r.from, -n), to: addDays(r.from, -1) };
}

/**
 * What "dibanding sebelumnya" sets side by side. A range still in progress is cut
 * off at today and compared with the same number of elapsed days of the previous
 * one — otherwise every running month would look like a drop.
 */
export function comparisonRanges(r: DateRange, today = todayISO()): { now: DateRange; before: DateRange; partial: boolean } {
  const prev = previousRange(r);
  if (today < r.from || today >= r.to) return { now: r, before: prev, partial: false };
  const to = addDays(prev.from, daysBetween(r.from, today) - 1);
  return { now: { from: r.from, to: today }, before: { from: prev.from, to: to > prev.to ? prev.to : to }, partial: true };
}

/** Signed change in percent, or null when there is no base to compare with. */
export function pctChange(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / before) * 100);
}
