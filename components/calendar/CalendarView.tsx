"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { CalendarSearch, CalendarX2, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { addDays, weekStart } from "@/lib/analytics";
import { dayBlocks, monthGrid, monthRows } from "@/lib/calendar";
import { activeFilterCount, applyFilters, catMap } from "@/lib/filters";
import type { Filters } from "@/lib/filters";
import { fmt, fmtLong, parseD, rangeLabel, timeLabel, todayISO } from "@/lib/format";
import type { CalMode } from "@/lib/prefs";
import type { Activity, Category, Group } from "@/lib/types";
import CategoryFilter from "../journal/CategoryFilter";
import { CatTag, EvidenceCell, EvidenceCount, RowMenu, SearchBox, whenOf } from "../journal/parts";
import { ModalFrame, Segmented } from "../Motion";
import type { Actions, NavDir } from "../types";
import { ModalBody, ModalHeader } from "../ui/modal";
import { Button, Card, EmptyState, IconButton, PageHeader, cx, inputCls } from "../ui/primitives";

const MODES: { value: CalMode; label: string }[] = [
  { value: "month", label: "Bulan" },
  { value: "week", label: "Minggu" },
  { value: "day", label: "Hari" },
];
const UNIT: Record<CalMode, string> = { month: "Bulan", week: "Minggu", day: "Hari" };
const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const HOUR = 48;

/** RK colour as a tint with a solid edge: the label keeps normal text contrast
    whatever colour the user picked. */
const tint = (color: string): React.CSSProperties => ({
  background: `color-mix(in srgb, ${color} 16%, var(--surface))`,
  borderLeft: `3px solid ${color}`,
});

type Props = {
  activities: Activity[]; categories: Category[]; groups: Group[]; actions: Actions;
  mode: CalMode; date: string; navDir: NavDir; filters: Filters; nearest: string | null;
  search: string; searching: boolean; readOnly: boolean; isMobile: boolean;
};

function CalendarView(p: Props) {
  const { activities, categories, actions, mode, date, filters } = p;
  const { q, cat, completeness } = filters;
  const cats = useMemo(() => catMap(categories), [categories]);
  const acts = useMemo(
    () => applyFilters(activities, { q, cat, completeness, from: "", to: "" }, cats),
    [activities, cats, q, cat, completeness],
  );
  const today = todayISO();
  const span =
    mode === "month"
      ? (() => { const g = monthGrid(date); return { from: g.from, to: addDays(g.from, g.weeks * 7 - 1) }; })()
      : mode === "week"
        ? { from: weekStart(date), to: addDays(weekStart(date), 6) }
        : { from: date, to: date };
  const inSpan = (a: Activity) => a.startDate <= span.to && (a.endDate || a.startDate) >= span.from;
  const shown = acts.filter(inSpan).length;
  const hidden = activities.filter(inSpan).length - shown;
  const narrowed = !!q || activeFilterCount(filters) > 0;
  const label = mode === "month" ? fmt(date, { month: "long", year: "numeric" }) : mode === "week" ? rangeLabel(span.from, span.to) : fmtLong(date);
  const atToday = mode === "month" ? date.slice(0, 7) === today.slice(0, 7) : span.from <= today && today <= span.to;
  const key = mode === "month" ? date.slice(0, 7) : span.from;
  const stepBtn = (delta: number, size: "sm" | "md" = "md") => (
    <IconButton size={size} variant="secondary" label={`${UNIT[mode]} ${delta < 0 ? "sebelumnya" : "berikutnya"}`} title={`${UNIT[mode]} ${delta < 0 ? "sebelumnya (←)" : "berikutnya (→)"}`} onClick={() => actions.stepDate(delta)}>
      {delta < 0 ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
    </IconButton>
  );

  return (
    <div className="mx-auto w-full max-w-[1280px]">
      <PageHeader title={label} note={`${shown} kegiatan${narrowed ? " cocok" : ""}`}>
        <Segmented label="Tampilan kalender" options={MODES} value={mode} onChange={actions.setCalMode} />
        <div className="flex items-center gap-2 max-md:hidden">
          <Button onClick={() => actions.setCalDate(today)} disabled={atToday}>Hari ini</Button>
          {stepBtn(-1)}
          {stepBtn(1)}
        </div>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchBox value={p.search} busy={p.searching} onChange={actions.setSearch} className="min-w-[200px] flex-1 md:max-w-[320px]" />
        <CategoryFilter value={cat} onChange={(v) => actions.setFilter({ cat: v })} activities={activities} categories={categories} groups={p.groups} />
        <input type="date" aria-label="Lompat ke tanggal" value={date} onChange={(e) => actions.setCalDate(e.target.value)} className={cx(inputCls, "!w-[150px] shadow-card")} />
        {narrowed && <Button variant="ghost" onClick={actions.clearFilters}>Hapus filter</Button>}
      </div>

      {narrowed && hidden > 0 && (
        <div className="jkk-in mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-fill px-3 py-2 text-sm text-text-2">
          <span>{shown ? `${hidden} kegiatan lain pada ${UNIT[mode].toLowerCase()} ini tidak cocok dengan filter.` : `Tidak ada yang cocok pada ${UNIT[mode].toLowerCase()} ini.`}</span>
          {!shown && p.nearest && <JumpButton iso={p.nearest} actions={actions} />}
        </div>
      )}
      {narrowed && !shown && !hidden && p.nearest && (
        <div className="jkk-in mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-fill px-3 py-2 text-sm text-text-2">
          <span>Tidak ada yang cocok pada {UNIT[mode].toLowerCase()} ini.</span>
          <JumpButton iso={p.nearest} actions={actions} />
        </div>
      )}

      {/* Keyed on the period: stepping slides the new one in from its side. */}
      <div key={mode + key} className={cx("overflow-x-clip", `jkk-nav-${p.navDir}`)}>
        {mode === "month" ? (
          <Month acts={acts} cats={cats} date={date} today={today} actions={actions} isMobile={p.isMobile} />
        ) : (
          <TimeGrid days={mode === "week" ? Array.from({ length: 7 }, (_, i) => addDays(span.from, i)) : [date]} focus={date} acts={acts} cats={cats} today={today} actions={actions} readOnly={p.readOnly} />
        )}
      </div>

      {/* Phones: stepping stays under the thumb however long the page is. */}
      <nav aria-label={`Navigasi ${UNIT[mode].toLowerCase()}`} className="jkk-noprint pointer-events-none sticky bottom-[calc(68px+env(safe-area-inset-bottom,0px))] z-20 mt-4 flex justify-center md:hidden">
        <div className="pointer-events-auto flex items-center gap-1 rounded-card border border-sep-2 bg-surface p-1 shadow-pop">
          <IconButton label={`${UNIT[mode]} sebelumnya`} onClick={() => actions.stepDate(-1)}><ChevronLeft className="h-5 w-5" /></IconButton>
          <Button variant="ghost" className="!text-accent-text" disabled={atToday} onClick={() => actions.setCalDate(today)}>Hari ini</Button>
          <IconButton label={`${UNIT[mode]} berikutnya`} onClick={() => actions.stepDate(1)}><ChevronRight className="h-5 w-5" /></IconButton>
        </div>
      </nav>
    </div>
  );
}

export default memo(CalendarView);

function JumpButton({ iso, actions }: { iso: string; actions: Actions }) {
  return (
    <Button size="sm" icon={<CalendarSearch aria-hidden className="h-4 w-4 text-text-3" />} onClick={() => actions.setCalDate(iso)}>
      Lompat ke {fmt(iso, { day: "numeric", month: "long", year: "numeric" })}
    </Button>
  );
}

function Month({ acts, cats, date, today, actions, isMobile }: {
  acts: Activity[]; cats: Map<string, Category>; date: string; today: string; actions: Actions; isMobile: boolean;
}) {
  // Phones get thin unlabelled lines (tap the day for details); a labelled bar
  // would be two letters wide there.
  const laneH = isMobile ? 8 : 24;
  const rows = useMemo(() => monthRows(acts, date, isMobile ? 6 : 4), [acts, date, isMobile]);
  const month = date.slice(0, 7);
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-7 border-b border-sep bg-surface-2">
        {WEEKDAYS.map((d, i) => <span key={d} className={cx("py-2 text-center text-xs font-medium", i > 4 ? "text-text-3" : "text-text-2")}>{d}</span>)}
      </div>
      {rows.map((w) => (
        <div key={w.from} className="relative grid grid-cols-7 border-b border-sep last:border-0" style={{ minHeight: isMobile ? 76 : 36 + 4 * laneH + 8 }}>
          {w.days.map((iso, c) => {
            const n = w.bars.filter((b) => b.col <= c && c < b.col + b.span).length + w.more[c];
            const out = iso.slice(0, 7) !== month;
            return (
              <button
                key={iso}
                type="button"
                onClick={() => actions.openDay(iso)}
                aria-label={`${fmtLong(iso)}, ${n ? `${n} kegiatan` : "tidak ada kegiatan"}`}
                aria-current={iso === today ? "date" : undefined}
                className={cx("jkk-noscale jkk-cal-cell flex cursor-pointer flex-col items-start justify-between border-r border-sep p-1.5 text-left -outline-offset-2 last:border-r-0 hover:bg-fill focus-visible:-outline-offset-2", out && "bg-surface-2")}
              >
                <span className={cx("flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs tabular-nums", iso === today ? "bg-accent font-semibold text-white" : out ? "text-text-3" : "font-medium text-text")}>
                  {parseD(iso).getDate()}
                </span>
                {w.more[c] > 0 && (
                  <span aria-hidden className="pl-1 text-2xs font-medium text-text-2">+{w.more[c]}{!isMobile && " lagi"}</span>
                )}
              </button>
            );
          })}
          <div className="pointer-events-none absolute inset-x-0 top-[34px]">
            {w.bars.map((b, i) => {
              const color = cats.get(b.a.categoryId)?.color || "#8e8e93";
              const pos: React.CSSProperties = {
                left: `calc(${(b.col / 7) * 100}% + 3px)`,
                width: `calc(${(b.span / 7) * 100}% - 7px)`,
                top: b.lane * laneH,
                animation: `jkk-hit .3s var(--ease-out) ${Math.min(i, 10) * 14}ms backwards`,
              };
              if (isMobile) return <span key={b.a.id} aria-hidden className="absolute h-[5px] rounded-sm" style={{ ...pos, background: color }} />;
              return (
                <button
                  key={b.a.id}
                  type="button"
                  onClick={() => actions.open(b.a.id)}
                  title={[b.a.title, timeLabel(b.a), cats.get(b.a.categoryId)?.name].filter(Boolean).join("\n")}
                  className={cx("jkk-noscale pointer-events-auto absolute flex h-[21px] cursor-pointer items-center gap-1 overflow-hidden px-1.5 text-left text-xs text-text hover:brightness-95 dark:hover:brightness-125", b.isStart && "rounded-l-[5px]", b.isEnd && "rounded-r-[5px]")}
                  style={{ ...pos, ...tint(color), ...(b.isStart ? null : { borderLeft: "none" }) }}
                >
                  {b.isStart && b.a.startTime && b.span === 1 && <span className="shrink-0 text-2xs tabular-nums text-text-2">{b.a.startTime}</span>}
                  <span className="truncate">{b.a.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </Card>
  );
}

const GUTTER = 56;
/** Hour grid shared by the week (7 columns) and day (1 column) views. */
function TimeGrid({ days, focus, acts, cats, today, actions, readOnly }: {
  days: string[]; focus: string; acts: Activity[]; cats: Map<string, Category>; today: string; actions: Actions; readOnly: boolean;
}) {
  const single = days.length === 1;
  const gridRef = useRef<HTMLDivElement>(null);
  // Narrow screens scroll the week sideways: start at the chosen day, not Monday.
  const col = days.indexOf(focus);
  useEffect(() => {
    const box = gridRef.current?.parentElement;
    if (box && col >= 0) box.scrollLeft = (col * (box.scrollWidth - GUTTER)) / 7;
  }, [col, days[0]]);
  const cols = days.map((iso) => {
    const on = acts.filter((a) => a.startDate <= iso && (a.endDate || a.startDate) >= iso);
    return { iso, blocks: dayBlocks(on, iso), untimed: on.filter((a) => !a.startTime) };
  });
  const all = cols.flatMap((c) => c.blocks);
  const from = Math.min(7, ...all.map((b) => Math.floor(b.start / 60)));
  const to = Math.max(18, ...all.map((b) => Math.ceil(b.end / 60)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const now = useNow();
  const cells = `${GUTTER}px repeat(${days.length}, minmax(${single ? 0 : 116}px, 1fr))`;
  const hasUntimed = cols.some((c) => c.untimed.length);

  if (single && !all.length && !hasUntimed) {
    return (
      <Card>
        <EmptyState icon={<CalendarX2 />} title="Tidak ada kegiatan pada tanggal ini">
          {!readOnly && <Button variant="primary" icon={<Plus aria-hidden className="h-4 w-4" />} onClick={() => actions.create({ startDate: days[0] })}>Catat kegiatan</Button>}
        </EmptyState>
      </Card>
    );
  }
  return (
    <Card className="overflow-x-auto" tabIndex={single ? undefined : 0} aria-label={single ? undefined : "Kalender mingguan"}>
      <div ref={gridRef} style={{ minWidth: single ? undefined : 880 }}>
        {!single && (
          <div className="grid border-b border-sep bg-surface-2" style={{ gridTemplateColumns: cells }}>
            <span className="sticky left-0 z-10 bg-surface-2" />
            {days.map((iso) => (
              <button key={iso} type="button" onClick={() => actions.openDay(iso)} aria-label={fmtLong(iso)} className="jkk-noscale flex cursor-pointer items-center justify-center gap-1.5 border-l border-sep py-2 text-xs text-text-2 -outline-offset-2 hover:bg-fill">
                {fmt(iso, { weekday: "short" })}
                <span className={cx("flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-sm font-semibold tabular-nums", iso === today ? "bg-accent text-white" : "text-text")}>{parseD(iso).getDate()}</span>
              </button>
            ))}
          </div>
        )}
        {hasUntimed && (
          <div className="grid border-b border-sep" style={{ gridTemplateColumns: cells }}>
            <span className="sticky left-0 z-10 bg-surface py-2 pr-2 text-right text-2xs text-text-3">Tanpa jam</span>
            {cols.map((c) => (
              <div key={c.iso} className={cx("min-w-0 space-y-1 border-l border-sep p-1", single && "p-2")}>
                {(single ? c.untimed : c.untimed.slice(0, 3)).map((a) => (
                  <button key={a.id} type="button" title={a.title} onClick={() => actions.open(a.id)} className="jkk-noscale block w-full cursor-pointer truncate rounded-[5px] px-1.5 py-0.5 text-left text-xs text-text hover:brightness-95 dark:hover:brightness-125" style={tint(cats.get(a.categoryId)?.color || "#8e8e93")}>
                    {a.title}
                  </button>
                ))}
                {!single && c.untimed.length > 3 && (
                  <button type="button" onClick={() => actions.openDay(c.iso)} className="jkk-noscale cursor-pointer px-1.5 text-2xs font-medium text-text-2 hover:text-text">+{c.untimed.length - 3} lagi</button>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="grid" style={{ gridTemplateColumns: cells }}>
          <div aria-hidden className="sticky left-0 z-10 bg-surface">
            {hours.map((h, i) => (
              <div key={h} className="relative" style={{ height: HOUR }}>
                {i > 0 && <span className="absolute -top-2 right-2 text-2xs tabular-nums text-text-3">{String(h).padStart(2, "0")}.00</span>}
              </div>
            ))}
          </div>
          {cols.map((c) => (
            <div
              key={c.iso}
              className={cx("relative border-l border-sep", c.iso === today && "bg-[color-mix(in_srgb,var(--accent)_3%,transparent)]")}
              style={{ height: hours.length * HOUR, backgroundImage: `repeating-linear-gradient(to bottom, var(--chart-grid) 0 1px, transparent 1px ${HOUR}px)` }}
            >
              {c.blocks.map((b, i) => {
                const cat = cats.get(b.a.categoryId);
                const h = Math.max(((b.end - b.start) / 60) * HOUR - 2, 20);
                return (
                  <button
                    key={b.a.id}
                    type="button"
                    onClick={() => actions.open(b.a.id)}
                    title={[b.a.title, timeLabel(b.a), cat?.name].filter(Boolean).join("\n")}
                    className="jkk-noscale absolute flex cursor-pointer flex-col items-start overflow-hidden rounded-md px-1.5 py-0.5 text-left text-xs text-text hover:brightness-95 dark:hover:brightness-125"
                    style={{
                      ...tint(cat?.color || "#8e8e93"),
                      top: ((b.start - from * 60) / 60) * HOUR + 1,
                      height: h,
                      left: `calc(${(b.lane / b.lanes) * 100}% + 2px)`,
                      width: `calc(${100 / b.lanes}% - 5px)`,
                      animation: `jkk-hit .3s var(--ease-out) ${Math.min(i, 8) * 20}ms backwards`,
                    }}
                  >
                    <span className={cx("w-full font-medium leading-4", h < 38 ? "truncate" : "line-clamp-2")}>{b.a.title}</span>
                    {h >= 38 && <span className="text-2xs tabular-nums text-text-2">{timeLabel(b.a)}</span>}
                    {single && h >= 60 && <span className="w-full truncate text-2xs text-text-2">{cat?.name}</span>}
                  </button>
                );
              })}
              {c.iso === today && now >= from * 60 && now <= to * 60 && (
                <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-danger" style={{ top: ((now - from * 60) / 60) * HOUR }}>
                  <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-danger" />
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

/** Minutes since midnight, refreshed so the "now" line keeps moving. */
function useNow(): number {
  const read = () => new Date().getHours() * 60 + new Date().getMinutes();
  const [now, setNow] = useState(read);
  useEffect(() => {
    const t = setInterval(() => setNow(read()), 60000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Everything on one date, opened from any calendar cell. */
export function DayPanel({ iso, activities, categories, filters, actions, navDir, readOnly, isMobile, onClose }: {
  iso: string; activities: Activity[]; categories: Category[]; groups: Group[]; filters: Filters; actions: Actions; navDir: NavDir; readOnly: boolean; isMobile: boolean; onClose: () => void;
}) {
  const cats = catMap(categories);
  const all = activities.filter((a) => a.startDate <= iso && (a.endDate || a.startDate) >= iso);
  const items = applyFilters(all, filters, cats).sort((a, b) => (a.startTime || "~").localeCompare(b.startTime || "~"));
  const hidden = all.length - items.length;
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current?.parentElement) body.current.parentElement.scrollTop = 0;
  }, [iso]);
  return (
    <ModalFrame isMobile={isMobile} label={`Kegiatan ${fmtLong(iso)}`} variant="panel" width={500} zIndex={55} onRequestClose={onClose}>
      <ModalHeader title={<span className="inline-block first-letter:uppercase">{fmt(iso, { weekday: "long", day: "numeric", month: "long" })}</span>} note={`${items.length} kegiatan`} onClose={onClose}>
        <IconButton label="Hari sebelumnya" onClick={() => actions.stepDate(-1)}><ChevronLeft className="h-[18px] w-[18px]" /></IconButton>
        <IconButton label="Hari berikutnya" onClick={() => actions.stepDate(1)}><ChevronRight className="h-[18px] w-[18px]" /></IconButton>
      </ModalHeader>
      <ModalBody className="!px-3 !py-3 max-md:min-h-[46dvh]">
        <div ref={body} key={iso} className={`jkk-nav-${navDir}`}>
          {hidden > 0 && (
            <div className="mb-2 flex items-center gap-2 rounded-control bg-fill py-1 pl-3 pr-1 text-sm text-text-2">
              <span className="flex-1">{hidden} kegiatan tidak cocok dengan filter.</span>
              <Button size="sm" variant="ghost" className="!text-accent-text" onClick={actions.clearFilters}>Tampilkan</Button>
            </div>
          )}
          {!items.length && !hidden && <EmptyState compact icon={<CalendarX2 />} title="Tidak ada kegiatan" />}
          <ul className="m-0 list-none p-0">
            {items.map((a) => {
              const images = (a.evidence || []).filter((e) => e.type === "image");
              return (
                <li key={a.id} onClick={() => actions.open(a.id)} className="jkk-table-row flex cursor-pointer items-start gap-3 rounded-control px-2 py-3">
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={(e) => { e.stopPropagation(); actions.open(a.id); }} className="jkk-noscale cursor-pointer text-left text-base font-medium text-text [overflow-wrap:anywhere]">{a.title}</button>
                    {a.capaian && <p className="m-0 mt-0.5 line-clamp-3 text-sm text-text-2">{a.capaian}</p>}
                    <CatTag category={cats.get(a.categoryId)} className="mt-1.5 text-xs [&>span:first-child]:mt-1" />
                    <p className="m-0 mt-1 flex gap-3 text-xs tabular-nums text-text-3"><span>{whenOf(a) || "tanpa jam"}</span><EvidenceCount a={a} /></p>
                  </div>
                  {images.length > 0 && <EvidenceCell a={{ ...a, evidence: images }} actions={actions} size={52} />}
                  <RowMenu a={a} actions={actions} readOnly={readOnly} />
                </li>
              );
            })}
          </ul>
          {!readOnly && (
            <Button className="mt-2 w-full" icon={<Plus aria-hidden className="h-4 w-4" />} onClick={() => actions.create({ startDate: iso })}>Catat kegiatan di tanggal ini</Button>
          )}
        </div>
      </ModalBody>
    </ModalFrame>
  );
}
