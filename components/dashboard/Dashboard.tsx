"use client";

import React, { memo, useMemo, useState } from "react";
import { ArrowRight, CornerDownLeft, NotebookPen, Paperclip, Plus, Target } from "lucide-react";
import { addDays, byCategory, durationLabel, foldTail, grainFor, GRAIN_LABEL, hoursLabel, minutesPerDay, summarize, totalMinutes, trend, weekStart } from "@/lib/analytics";
import type { RangeState } from "@/lib/analytics";
import { catMap } from "@/lib/filters";
import { fmt, fmtLong, rangeLabel, timeLabel, todayISO } from "@/lib/format";
import type { Activity, Category, Group } from "@/lib/types";
import ChartCard from "../charts/ChartCard";
import { Kpi } from "../charts/Kpi";
import { RankedBars, RankedTable } from "../charts/RankedBars";
import { TrendChart, TrendTable } from "../charts/TrendChart";
import type { Measure } from "../charts/TrendChart";
import { hhmm, int, metrics } from "../charts/metrics";
import { Segmented } from "../Motion";
import type { Actions } from "../types";
import RangePicker from "../ui/RangePicker";
import { Button, Card, CardHeader, Dot, EmptyState, PageHeader, cx } from "../ui/primitives";

const MEASURES: { value: Measure; label: string }[] = [
  { value: "count", label: "Kegiatan" },
  { value: "minutes", label: "Jam" },
];

function greeting(): string {
  const h = new Date().getHours();
  return h < 4 ? "Selamat malam" : h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam";
}

function Dashboard({ activities, categories, groups, actions, range, recentId }: {
  activities: Activity[]; categories: Category[]; groups: Group[]; actions: Actions; range: RangeState; recentId: string | null;
}) {
  const [measure, setMeasure] = useState<Measure>("count");
  const { preset, from, to } = range;
  const today = todayISO();
  const view = useMemo(() => {
    const r = { preset, from, to };
    return { ...metrics(activities, r), trend: trend(activities, r), rows: byCategory(activities, categories, r) };
  }, [activities, categories, preset, from, to]);
  const { sum, delta } = view;
  const top = foldTail(view.rows, 6, measure);
  const recent = useMemo(
    () =>
      activities
        .filter((a) => a.startDate <= today)
        .sort((a, b) => (a.startDate > b.startDate ? -1 : a.startDate < b.startDate ? 1 : (b.startTime || "").localeCompare(a.startTime || "")))
        .slice(0, 6),
    [activities, today],
  );

  if (!activities.length) return <FirstRun hasPlans={categories.some((c) => c.groupId)} actions={actions} />;

  const complete = sum.count ? Math.round((sum.complete / sum.count) * 100) : 0;
  const noEvidence = sum.count - sum.withEvidence;
  const noTime = sum.count - sum.timed;
  const show = (completeness: "no-evidence" | "no-time") => actions.showJournal({ completeness, range });

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <PageHeader title={greeting()} note={<span className="inline-block first-letter:uppercase">{fmtLong(today)}</span>}>
        <RangePicker value={range} onChange={actions.setDashRange} activities={activities} groups={groups} />
      </PageHeader>

      <QuickAdd actions={actions} />

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <Kpi i={0} label="Total kegiatan" value={sum.count} format={int} delta={delta.count}>
          {!delta.count && `${sum.activeDays} hari terisi, ${rangeLabel(from, to)}`}
        </Kpi>
        <Kpi i={1} label="Jam tercatat" value={sum.minutes} format={hoursLabel} unit="jam" delta={delta.minutes}>
          {!delta.minutes && `dari ${sum.timed} kegiatan yang ada jamnya`}
        </Kpi>
        <Kpi i={2} label="Rata-rata durasi" value={sum.avgMinutes} format={hhmm} unit="jam per sesi" delta={delta.avg}>
          {!delta.avg && (sum.sessions ? `${int(sum.sessions)} sesi berjam` : "belum ada kegiatan berjam")}
        </Kpi>
        <Kpi i={3} label="Catatan lengkap" value={complete} format={(n) => `${Math.round(n)}%`}>
          {!sum.count ? "belum ada kegiatan" : !noEvidence && !noTime ? "semua punya bukti dan jam" : (
            <span className="flex flex-wrap gap-x-2 gap-y-0.5">
              {noEvidence > 0 && <LinkText onClick={() => show("no-evidence")}>{noEvidence} tanpa bukti</LinkText>}
              {noTime > 0 && <LinkText onClick={() => show("no-time")}>{noTime} tanpa jam</LinkText>}
            </span>
          )}
        </Kpi>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <ChartCard
          className="md:col-span-2"
          title={measure === "count" ? "Kegiatan" : "Jam kerja"}
          note={`${rangeLabel(from, to)}, ${GRAIN_LABEL[grainFor(range)]}`}
          controls={<Segmented label="Ukuran" options={MEASURES} value={measure} onChange={setMeasure} className="!h-8" />}
          chart={<TrendChart data={view.trend} measure={measure} onPick={(b) => actions.showJournal({ range: { preset: "custom", from: b.from, to: b.to } })} />}
          table={<TrendTable data={view.trend} />}
        />
        <WeekCard activities={activities} today={today} actions={actions} />
      </div>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <ChartCard
          title="Sebaran rencana kinerja"
          note={measure === "count" ? "Menurut jumlah kegiatan" : "Menurut jam tercatat"}
          chart={
            top.rows.length ? (
              <div className="-mx-2"><RankedBars rows={top.rows} by={measure} onPick={(cat) => actions.showJournal({ cat, range })} /></div>
            ) : (
              <p className="m-0 py-8 text-center text-sm text-text-3">Tidak ada data pada rentang ini.</p>
            )
          }
          table={<RankedTable rows={view.rows} />}
        />
        <RecentCard items={recent} categories={categories} actions={actions} recentId={recentId} />
      </div>
    </div>
  );
}

export default memo(Dashboard);

function LinkText({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="jkk-noscale cursor-pointer text-accent-text underline-offset-2 hover:underline max-md:py-1">
      {children}
    </button>
  );
}

/** Title first; Enter opens the full form with it filled in. */
function QuickAdd({ actions }: { actions: Actions }) {
  const [title, setTitle] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        actions.create(title.trim() ? { title: title.trim() } : undefined);
        setTitle("");
      }}
      className="jkk-field flex items-center gap-2 rounded-card border border-sep-2 bg-surface py-1.5 pl-4 pr-1.5 shadow-card"
    >
      <NotebookPen aria-hidden className="h-[18px] w-[18px] shrink-0 text-text-3" />
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Catat kegiatan baru"
        placeholder="Apa yang dikerjakan hari ini?"
        className="h-9 min-w-0 flex-1 border-0 bg-transparent px-1 text-base text-text outline-none placeholder:text-text-3 focus-visible:outline-none"
      />
      <Button type="submit" variant="primary" icon={title.trim() ? <CornerDownLeft aria-hidden className="h-4 w-4" /> : <Plus aria-hidden className="h-4 w-4" />}>
        {title.trim() ? "Lanjut isi" : "Catat"}
      </Button>
    </form>
  );
}

function WeekCard({ activities, today, actions }: { activities: Activity[]; today: string; actions: Actions }) {
  const start = weekStart(today);
  const w = useMemo(() => {
    const week = { from: start, to: addDays(start, 6) };
    const month = { from: today.slice(0, 8) + "01", to: today };
    return { days: trend(activities, week, "day"), week: summarize(activities, week), month: summarize(activities, month) };
  }, [activities, start, today]);
  // Days an ongoing multi-day activity covers count too, unlike the trend.
  const busy = useMemo(() => w.days.map((d) => summarize(activities, { from: d.from, to: d.from })), [activities, w.days]);
  const max = Math.max(1, ...busy.map((b) => b.count));
  return (
    <Card className="flex flex-col">
      <CardHeader title="Minggu ini" note={rangeLabel(start, addDays(start, 6))} />
      <ul className="m-0 flex flex-1 list-none items-end gap-1 px-4 pt-4">
        {w.days.map((d, i) => {
          const n = busy[i].count;
          const on = d.from === today;
          return (
            <li key={d.key} className="flex-1">
              <button
                type="button"
                onClick={() => actions.openDay(d.from)}
                aria-label={`${d.full}, ${n} kegiatan`}
                title={`${d.full}: ${n} kegiatan`}
                className="jkk-noscale flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-control pb-1.5 pt-2 hover:bg-fill"
              >
                <span aria-hidden className="flex h-[92px] w-full items-end justify-center">
                  <span className={cx("w-5 rounded-t-[4px]", n ? "bg-accent" : "bg-[var(--chart-grid)]")} style={{ height: n ? Math.max(8, (n / max) * 92) : 3 }} />
                </span>
                <span className="text-xs font-medium tabular-nums text-text">{n || "–"}</span>
                <span className={cx("rounded-md px-1.5 text-xs", on ? "bg-accent font-medium text-white" : "text-text-3")}>{fmt(d.from, { weekday: "short" })}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <dl className="m-0 mt-4 grid grid-cols-2 border-t border-sep">
        {([["Minggu ini", w.week], ["Bulan ini", w.month]] as const).map(([label, s], i) => (
          <div key={label} className={cx("px-5 py-3.5", i > 0 && "border-l border-sep")}>
            <dt className="text-xs text-text-3">{label}</dt>
            <dd className="m-0 mt-1 text-sm text-text-2"><span className="font-semibold text-text">{s.count}</span> kegiatan</dd>
            <dd className="m-0 text-sm text-text-2"><span className="font-semibold text-text">{hoursLabel(s.minutes)}</span> jam</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function RecentCard({ items, categories, actions, recentId }: { items: Activity[]; categories: Category[]; actions: Actions; recentId: string | null }) {
  const cats = catMap(categories);
  return (
    <Card>
      <CardHeader title="Kegiatan terakhir">
        <Button size="sm" variant="ghost" onClick={() => actions.goto("journal")}>
          Semua<ArrowRight aria-hidden className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>
      <ul className="m-0 mt-2 list-none p-2">
        {items.map((a) => {
          const c = cats.get(a.categoryId);
          const ev = (a.evidence || []).length;
          const min = minutesPerDay(a);
          return (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => actions.open(a.id)}
                className={cx("jkk-noscale flex w-full cursor-pointer items-start gap-3 rounded-control px-3 py-2 text-left hover:bg-fill", a.id === recentId && "jkk-recent")}
              >
                <span className="w-12 shrink-0 pt-px text-xs tabular-nums text-text-3">{fmt(a.startDate, { day: "numeric", month: "short" })}</span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium text-text">{a.title}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-text-3">
                    <Dot color={c?.color || "#8e8e93"} />
                    <span className="truncate">{c?.name || "Tanpa Kategori"}</span>
                  </span>
                </span>
                <span className="shrink-0 pt-px text-right text-xs tabular-nums text-text-3">
                  {min ? durationLabel(totalMinutes(a)) : timeLabel(a) || ""}
                  {ev > 0 && (
                    <span className="mt-1 flex items-center justify-end gap-1" title={`${ev} bukti dukung`}>
                      <Paperclip aria-hidden className="h-3 w-3" />{ev}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function FirstRun({ hasPlans, actions }: { hasPlans: boolean; actions: Actions }) {
  return (
    <EmptyState
      icon={hasPlans ? <NotebookPen /> : <Target />}
      title={hasPlans ? "Belum ada kegiatan" : "Mulai dari periode dan rencana kinerja"}
      body={hasPlans ? "Catat kegiatan pertama. Ringkasan dan grafik muncul di sini setelahnya." : "Setiap kegiatan dicatat di bawah satu rencana kinerja, dan rencana kinerja berlaku pada satu periode."}
    >
      {hasPlans ? (
        <Button variant="primary" icon={<Plus aria-hidden className="h-4 w-4" />} onClick={() => actions.create()}>Catat kegiatan</Button>
      ) : (
        <Button variant="primary" onClick={() => actions.goto("plans")}>Atur rencana kinerja</Button>
      )}
    </EmptyState>
  );
}
