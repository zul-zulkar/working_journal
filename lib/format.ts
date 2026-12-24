import type { Activity, Category, Evidence, EvidenceLink, Group } from "./types";

// Framework-agnostic helpers ported from the prototype. Safe on server + client.

export const PALETTE = [
  "#0A84FF",
  "#FF9F0A",
  "#34C759",
  "#BF5AF2",
  "#FF375F",
  "#30B0C7",
  "#5E5CE6",
  "#FFD60A",
  "#AC8E68",
  "#64D2FF",
];

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function parseD(iso: string): Date {
  const p = (iso || "").split("-").map(Number);
  return new Date(p[0] || 2000, (p[1] || 1) - 1, p[2] || 1);
}

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}

export function todayISO(): string {
  return toISO(new Date());
}

export function fmt(iso: string, opts: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat("id-ID", opts).format(parseD(iso));
  } catch {
    return iso;
  }
}

export function fmtLong(iso: string): string {
  return fmt(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function fmtMed(iso: string): string {
  return fmt(iso, { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDay(iso: string): string {
  return fmt(iso, { day: "numeric", month: "short" });
}

export function rangeLabel(s: string, e?: string): string {
  if (!e || s === e) return fmtMed(s);
  const ds = parseD(s);
  const de = parseD(e);
  if (ds.getFullYear() === de.getFullYear() && ds.getMonth() === de.getMonth()) {
    const mo = fmt(s, { month: "short" });
    return `${ds.getDate()}–${de.getDate()} ${mo} ${de.getFullYear()}`;
  }
  if (ds.getFullYear() === de.getFullYear()) return `${fmtDay(s)} – ${fmtMed(e)}`;
  return `${fmtMed(s)} – ${fmtMed(e)}`;
}

export function timeLabel(a: Pick<Activity, "startTime" | "endTime">): string {
  if (a.startTime && a.endTime) return `${a.startTime}–${a.endTime}`;
  if (a.startTime) return `mulai ${a.startTime}`;
  return "";
}

/** "HH:mm" → minutes since midnight. Invalid/empty input yields 0. */
export function timeToMinutes(t: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || "");
  if (!m) return 0;
  return Math.min(23, parseInt(m[1], 10) || 0) * 60 + Math.min(59, parseInt(m[2], 10) || 0);
}

export function daysSpan(a: Pick<Activity, "startDate" | "endDate">): number {
  const s = parseD(a.startDate);
  const e = parseD(a.endDate || a.startDate);
  return Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
}

export function catById(
  categories: Category[],
  id: string,
): Category | undefined {
  return categories.find((c) => c.id === id);
}

// ── Grouping by date range (periode) ─────────────────────────────────────────
// ISO yyyy-mm-dd strings compare correctly with < / >, so date-range maths is
// plain string comparison — no Date objects, no timezone drift.

/** Do the inclusive ranges [aStart,aEnd] and [bStart,bEnd] share any day? */
export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && aEnd >= bStart;
}

export function groupById(
  groups: Group[],
  id: string | undefined,
): Group | undefined {
  if (!id) return undefined;
  return groups.find((g) => g.id === id);
}

/**
 * First existing group whose range overlaps [startDate,endDate]. Used to reject
 * a new/edited group that would collide (groups must stay non-overlapping).
 * `excludeId` skips the group being edited so it doesn't clash with itself.
 */
export function overlappingGroup(
  groups: Group[],
  startDate: string,
  endDate: string,
  excludeId?: string,
): Group | undefined {
  return groups.find(
    (g) =>
      g.id !== excludeId &&
      rangesOverlap(g.startDate, g.endDate, startDate, endDate),
  );
}

/**
 * Validate a group's date range. Returns an error message (Indonesian) or null.
 * `name` optional so it can validate inline date edits too.
 */
export function validateGroupRange(
  groups: Group[],
  startDate: string,
  endDate: string,
  opts?: { name?: string; excludeId?: string },
): string | null {
  if (opts && opts.name !== undefined && !opts.name.trim()) {
    return "Nama periode wajib diisi.";
  }
  if (!startDate || !endDate) return "Tanggal mulai dan selesai wajib diisi.";
  if (endDate < startDate)
    return "Tanggal selesai tidak boleh sebelum tanggal mulai.";
  const clash = overlappingGroup(groups, startDate, endDate, opts?.excludeId);
  if (clash) {
    return `Rentang tanggal beririsan dengan periode "${clash.name}" (${rangeLabel(
      clash.startDate,
      clash.endDate,
    )}). Antar-periode tidak boleh tumpang tindih.`;
  }
  return null;
}

/**
 * Rencana Kinerja selectable for an activity spanning [startDate,endDate]: those
 * whose group's range overlaps it. Ungrouped ones are hidden (per app rule).
 */
export function categoriesInRange(
  categories: Category[],
  groups: Group[],
  startDate: string,
  endDate: string,
): Category[] {
  if (!startDate) return [];
  const end = endDate && endDate >= startDate ? endDate : startDate;
  const okGroupIds = new Set(
    groups
      .filter((g) => rangesOverlap(g.startDate, g.endDate, startDate, end))
      .map((g) => g.id),
  );
  return categories.filter((c) => c.groupId && okGroupIds.has(c.groupId));
}

/** Pick black/white text for legibility on a hex background. */
export function readableOn(hex: string): string {
  try {
    const h = hex.replace("#", "");
    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return L > 0.62 ? "#1d1d1f" : "#ffffff";
  } catch {
    return "#fff";
  }
}

/** A minutes document attached through the "Notulen" question. */
export const isNotulen = (e: Evidence): e is EvidenceLink & { notulen: true } => e.type === "link" && !!e.notulen;

/** Evidence image url: direct CDN url (Blob) or the legacy Drive proxy. */
export function imageUrl(img: { url?: string; fileId?: string }): string {
  if (img.url) return img.url;
  return `/api/image/${encodeURIComponent(img.fileId || "")}`;
}
