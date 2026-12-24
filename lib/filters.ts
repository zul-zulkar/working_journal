import type { Activity, Category } from "./types";
import { hasValidTime } from "./analytics";

// Pure filter / sort / page helpers shared by every journal view, so one query
// narrows the list, grid, table, calendar and day panel alike.

/** "Kelengkapan" is derived from the record itself — there is no status column. */
export type Completeness = "all" | "complete" | "no-evidence" | "no-time";

export const COMPLETENESS_LABEL: Record<Completeness, string> = {
  all: "Semua catatan",
  complete: "Lengkap",
  "no-evidence": "Tanpa bukti",
  "no-time": "Tanpa jam",
};

export type Filters = {
  /** Normalised (trimmed, lower-cased) query. */
  q: string;
  /** Category id, "none" (its Rencana Kinerja was deleted) or "all". */
  cat: string;
  completeness: Completeness;
  /** ISO dates; "" = open-ended. */
  from: string;
  to: string;
};

export const NO_FILTERS: Filters = { q: "", cat: "all", completeness: "all", from: "", to: "" };

export type Sort = "date-desc" | "date-asc" | "title" | "title-desc" | "cat" | "cat-desc" | "time" | "time-desc" | "duration" | "duration-desc";

export function matchesCompleteness(a: Activity, c: Completeness): boolean {
  if (c === "all") return true;
  const evidence = (a.evidence || []).length > 0;
  if (c === "no-evidence") return !evidence;
  if (c === "no-time") return !hasValidTime(a);
  return evidence && hasValidTime(a);
}

export function passes(a: Activity, f: Filters, cats: Map<string, Category>): boolean {
  const c = cats.get(a.categoryId);
  if (f.cat !== "all" && (f.cat === "none" ? !!c : a.categoryId !== f.cat)) return false;
  if (!matchesCompleteness(a, f.completeness)) return false;
  if (f.from && (a.endDate || a.startDate) < f.from) return false;
  if (f.to && a.startDate > f.to) return false;
  if (!f.q) return true;
  return (
    (a.title || "").toLowerCase().includes(f.q) ||
    (a.capaian || "").toLowerCase().includes(f.q) ||
    (a.uraian || "").toLowerCase().includes(f.q) ||
    (c?.name || "").toLowerCase().includes(f.q)
  );
}

export function catMap(categories: Category[]): Map<string, Category> {
  return new Map(categories.map((c) => [c.id, c]));
}

export function applyFilters(acts: Activity[], f: Filters, cats: Map<string, Category>): Activity[] {
  return acts.filter((a) => passes(a, f, cats));
}

/** How many filters are switched on (the search box is counted separately). */
export function activeFilterCount(f: Filters): number {
  return (f.cat !== "all" ? 1 : 0) + (f.completeness !== "all" ? 1 : 0) + (f.from || f.to ? 1 : 0);
}

export function sortActivities(
  acts: Activity[],
  sort: Sort,
  cats: Map<string, Category>,
  minutes: (a: Activity) => number,
): Activity[] {
  const desc = sort.endsWith("-desc");
  const key = sort.replace(/-(asc|desc)$/, "");
  const dir = desc ? -1 : 1;
  const text = (x: string, y: string) => x.localeCompare(y, "id");
  const byDate = (a: Activity, b: Activity) =>
    a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : text(a.startTime || "~", b.startTime || "~");
  return acts
    .map((a, i) => ({ a, i }))
    .sort((x, y) => {
      let d = 0;
      if (key === "date") d = x.a.startDate < y.a.startDate ? -1 : x.a.startDate > y.a.startDate ? 1 : 0;
      else if (key === "title") d = text(x.a.title || "", y.a.title || "");
      else if (key === "cat") d = text(cats.get(x.a.categoryId)?.name || "~", cats.get(y.a.categoryId)?.name || "~");
      else if (key === "time") {
        // Untimed rows go last whichever way the column is sorted.
        if (!x.a.startTime !== !y.a.startTime) return x.a.startTime ? -1 : 1;
        d = text(x.a.startTime, y.a.startTime);
      } else if (key === "duration") {
        const mx = minutes(x.a);
        const my = minutes(y.a);
        if (!mx !== !my) return mx ? -1 : 1;
        d = mx - my;
      }
      if (d) return d * dir;
      if (key !== "date") return byDate(y.a, x.a) || x.i - y.i;
      // Same day: keep the stored order (newest entry first), as before.
      return x.i - y.i;
    })
    .map((x) => x.a);
}

export type Page<T> = { items: T[]; page: number; pages: number; from: number; to: number; total: number };

/** Clamps the page, so deleting the last row of the last page steps back. */
export function paginate<T>(items: T[], page: number, size: number): Page<T> {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(Math.max(1, page), pages);
  const start = (p - 1) * size;
  const slice = items.slice(start, start + size);
  return { items: slice, page: p, pages, from: total ? start + 1 : 0, to: start + slice.length, total };
}

/** Page numbers to show: first, last, current ±1, with 0 marking a gap. */
export function pageWindow(page: number, pages: number): number[] {
  const want = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => want.add(n));
  if (page >= pages - 2) [pages - 1, pages - 2, pages - 3].forEach((n) => want.add(n));
  const nums = Array.from(want).filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: number[] = [];
  nums.forEach((n, i) => {
    const prev = nums[i - 1];
    if (i && n - prev === 2) out.push(n - 1);
    else if (i && n - prev > 2) out.push(0);
    out.push(n);
  });
  return out;
}

const CSV_HEAD = ["Tanggal mulai", "Tanggal selesai", "Jam mulai", "Jam selesai", "Rencana Kinerja", "Kegiatan", "Capaian", "Jumlah bukti", "Uraian", "Jumlah capaian"];

/** CSV (Excel-friendly) of exactly the rows given — i.e. what the filters show. */
export function toCsv(acts: Activity[], cats: Map<string, Category>): string {
  const cell = (v: string | number) => {
    let s = String(v ?? "");
    // A leading = + - @ would run as a formula when opened in a spreadsheet.
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = acts.map((a) => [
    a.startDate,
    a.endDate || a.startDate,
    a.startTime,
    a.endTime,
    cats.get(a.categoryId)?.name || "Tanpa Kategori",
    a.title,
    a.capaian,
    (a.evidence || []).length,
    a.uraian || "",
    a.jumlahCapaian || "",
  ]);
  return "\uFEFF" + [CSV_HEAD, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
