import type { Activity } from "./types";
import { addDays, daysBetween } from "./analytics";
import { parseD, timeToMinutes, toISO } from "./format";

// Layout maths for the calendar views (no React, so it can be tested directly).

export type Bar = { a: Activity; col: number; span: number; lane: number; isStart: boolean; isEnd: boolean };
export type WeekRow = { from: string; days: string[]; bars: Bar[]; lanes: number; /** Hidden bars per weekday column. */ more: number[] };

/** First and last day drawn for the month holding `iso` (whole Mon–Sun weeks). */
export function monthGrid(iso: string): { from: string; weeks: number } {
  const d = parseD(iso);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return { from: toISO(new Date(d.getFullYear(), d.getMonth(), 1 - offset)), weeks: Math.ceil((offset + days) / 7) };
}

/**
 * Packs activities into lanes per week. A day with more bars than `maxLanes`
 * gives its last lane to the "+n lagi" label, so nothing is hidden unannounced.
 */
export function monthRows(acts: Activity[], iso: string, maxLanes: number): WeekRow[] {
  const g = monthGrid(iso);
  return Array.from({ length: g.weeks }, (_, w) => {
    const from = addDays(g.from, w * 7);
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    const to = days[6];
    const bars: Bar[] = [];
    for (const a of acts) {
      const end = a.endDate && a.endDate > a.startDate ? a.endDate : a.startDate;
      if (end < from || a.startDate > to) continue;
      const s = a.startDate < from ? from : a.startDate;
      const e = end > to ? to : end;
      bars.push({ a, col: daysBetween(from, s) - 1, span: daysBetween(s, e), lane: 0, isStart: a.startDate >= from, isEnd: end <= to });
    }
    bars.sort((x, y) => x.col - y.col || y.span - x.span || (x.a.startTime || "~").localeCompare(y.a.startTime || "~"));
    const used: boolean[][] = [];
    for (const b of bars) {
      while (true) {
        const row = used[b.lane] || (used[b.lane] = new Array(7).fill(false));
        let free = true;
        for (let c = b.col; c < b.col + b.span; c++) if (row[c]) free = false;
        if (free) {
          for (let c = b.col; c < b.col + b.span; c++) row[c] = true;
          break;
        }
        b.lane++;
      }
    }
    const perDay = days.map((_, c) => bars.filter((b) => b.col <= c && c < b.col + b.span));
    const over = perDay.map((list) => list.some((b) => b.lane >= maxLanes));
    const hidden = (b: Bar) => {
      if (b.lane >= maxLanes) return true;
      if (b.lane < maxLanes - 1) return false;
      for (let c = b.col; c < b.col + b.span; c++) if (over[c]) return true;
      return false;
    };
    const shown = bars.filter((b) => !hidden(b));
    return {
      from,
      days,
      bars: shown,
      lanes: Math.min(maxLanes, used.length),
      more: perDay.map((list) => list.filter(hidden).length),
    };
  });
}

export type Block = { a: Activity; start: number; end: number; lane: number; lanes: number };

/**
 * Timed activities of one day, side by side where they overlap. Without a usable
 * end time a block is drawn 30 minutes tall.
 */
export function dayBlocks(acts: Activity[], iso: string): Block[] {
  const blocks: Block[] = acts
    .filter((a) => a.startTime && a.startDate <= iso && (a.endDate || a.startDate) >= iso)
    .map((a) => {
      const start = timeToMinutes(a.startTime);
      const end = a.endTime ? timeToMinutes(a.endTime) : 0;
      return { a, start, end: end > start ? end : start + 30, lane: 0, lanes: 1 };
    })
    .sort((x, y) => x.start - y.start || y.end - x.end);
  let cluster: Block[] = [];
  let ends: number[] = [];
  let clusterEnd = -1;
  const close = () => cluster.forEach((b) => (b.lanes = ends.length));
  for (const b of blocks) {
    if (b.start >= clusterEnd) {
      close();
      cluster = [];
      ends = [];
      clusterEnd = -1;
    }
    let lane = 0;
    while (ends[lane] !== undefined && ends[lane] > b.start) lane++;
    b.lane = lane;
    ends[lane] = b.end;
    cluster.push(b);
    clusterEnd = Math.max(clusterEnd, b.end);
  }
  close();
  return blocks;
}
