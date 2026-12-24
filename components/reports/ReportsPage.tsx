"use client";

import React, { memo, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChartNoAxesColumn, Download, Printer, Share2 } from "lucide-react";
import { GRAIN_LABEL, byCategory, clip, foldTail, grainFor, hoursLabel, previousRange, trend, weekdayHours } from "@/lib/analytics";
import type { CatRow, DateRange, RangeState } from "@/lib/analytics";
import { fmtMed, rangeLabel } from "@/lib/format";
import type { Activity, Category, Group } from "@/lib/types";
import ChartCard, { DataTable } from "../charts/ChartCard";
import { Kpi } from "../charts/Kpi";
import { RankedBars, RankedTable } from "../charts/RankedBars";
import { TrendChart, TrendTable } from "../charts/TrendChart";
import type { Compare, Measure } from "../charts/TrendChart";
import { hhmm, int, metrics } from "../charts/metrics";
import { Segmented } from "../Motion";
import type { Actions } from "../types";
import RangePicker from "../ui/RangePicker";
import { DropdownMenu, MenuItem } from "../ui/overlays";
import { Button, Card, CardHeader, Dot, EmptyState, PageHeader, Switch, cx } from "../ui/primitives";

const MEASURES: { value: Measure; label: string }[] = [
  { value: "count", label: "Kegiatan" },
  { value: "minutes", label: "Jam" },
];
const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

function ReportsPage({ activities, categories, groups, actions, range }: {
  activities: Activity[]; categories: Category[]; groups: Group[]; actions: Actions; range: RangeState;
}) {
  const [measure, setMeasure] = useState<Measure>("count");
  const [compareOn, setCompareOn] = useState(true);
  const { preset, from, to } = range;
  const view = useMemo(() => {
    const r = { preset, from, to };
    const grain = grainFor(r);
    const base = metrics(activities, r);
    return {
      ...base, grain,
      trend: trend(activities, r, grain),
      // Same grain, whole previous range, so columns line up one to one.
      prevTrend: base.before ? trend(activities, previousRange(r), grain) : null,
      rows: byCategory(activities, categories, r),
      heat: weekdayHours(activities, r),
      months: trend(activities, r, "month"),
      ids: activities.filter((a) => clip(a, r)).map((a) => a.id),
    };
  }, [activities, categories, preset, from, to]);
  const { sum, delta } = view;
  const compare: Compare | null =
    compareOn && view.prevTrend ? { label: rangeLabel(previousRange(range).from, previousRange(range).to), nowLabel: rangeLabel(from, to), buckets: view.prevTrend } : null;
  const top = foldTail(view.rows, 8, measure);
  const pick = (r: DateRange) => actions.showJournal({ range: { preset: "custom", from: r.from, to: r.to } });

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <PageHeader title="Laporan & Analitik" note={`${rangeLabel(from, to)}, ${sum.activeDays} dari ${sum.days} hari terisi`}>
        <RangePicker value={range} onChange={actions.setReportRange} activities={activities} groups={groups} />
        <DropdownMenu
          width={230}
          trigger={<Button icon={<Download aria-hidden className="h-4 w-4 text-text-3" />}>Ekspor<ChevronDown aria-hidden className="-mr-1 h-3.5 w-3.5 text-text-3" /></Button>}
        >
          <MenuItem icon={<Printer />} onSelect={() => actions.print(range)}>Cetak / simpan PDF</MenuItem>
          <MenuItem icon={<Download />} disabled={!sum.count} onSelect={() => actions.exportCsv(view.ids)}>CSV rentang ini</MenuItem>
          <MenuItem icon={<Download />} onSelect={actions.exportExcel}>Excel seluruh jurnal</MenuItem>
        </DropdownMenu>
        <Button icon={<Share2 aria-hidden className="h-4 w-4 text-text-3" />} onClick={() => actions.share({ from, to })}>Bagikan rentang ini</Button>
      </PageHeader>

      {!sum.count ? (
        <Card>
          <EmptyState icon={<ChartNoAxesColumn />} title="Tidak ada kegiatan pada rentang ini" body="Pilih rentang lain untuk melihat ringkasannya.">
            <Button onClick={() => actions.create()}>Catat kegiatan</Button>
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            <Kpi i={0} label="Kegiatan" value={sum.count} format={int} delta={delta.count}>{!delta.count && "belum ada periode pembanding"}</Kpi>
            <Kpi i={1} label="Jam tercatat" value={sum.minutes} format={hoursLabel} unit="jam" delta={delta.minutes}>{!delta.minutes && `dari ${sum.timed} kegiatan yang ada jamnya`}</Kpi>
            <Kpi i={2} label="Rata-rata durasi" value={sum.avgMinutes} format={hhmm} unit="jam per sesi" delta={delta.avg}>{!delta.avg && `${int(sum.sessions)} sesi berjam`}</Kpi>
            <Kpi i={3} label="Dengan bukti dukung" value={(sum.withEvidence / sum.count) * 100} format={(n) => `${Math.round(n)}%`}>{`${sum.withEvidence} dari ${sum.count} kegiatan`}</Kpi>
          </div>

          <ChartCard
            className="mt-4"
            title="Tren"
            note={GRAIN_LABEL[view.grain][0].toUpperCase() + GRAIN_LABEL[view.grain].slice(1)}
            controls={
              <>
                {view.prevTrend && <Switch checked={compareOn} onChange={setCompareOn} label="Bandingkan" />}
                <Segmented label="Ukuran" options={MEASURES} value={measure} onChange={setMeasure} className="!h-8" />
              </>
            }
            chart={<TrendChart data={view.trend} measure={measure} compare={compare} height={280} onPick={pick} />}
            table={<TrendTable data={view.trend} compare={compare} />}
          />

          <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
            <ChartCard
              title={measure === "count" ? "Kegiatan per rencana kinerja" : "Jam per rencana kinerja"}
              chart={
                top.rows.length ? (
                  <div className="-mx-2"><RankedBars rows={top.rows} by={measure} onPick={(cat) => actions.showJournal({ cat, range })} /></div>
                ) : (
                  <p className="m-0 py-8 text-center text-sm text-text-3">Belum ada jam tercatat pada rentang ini.</p>
                )
              }
              table={<RankedTable rows={view.rows} />}
            />
            <div className="space-y-4">
              <Heatmap heat={view.heat} />
              {view.months.length > 1 && (
                <Card>
                  <CardHeader title="Ringkasan bulanan" />
                  <div className="px-5 pb-4 pt-3">
                    <DataTable
                      caption="Ringkasan per bulan"
                      maxHeight={420}
                      head={[{ label: "Bulan" }, { label: "Kegiatan", num: true }, { label: "Jam", num: true }]}
                      rows={view.months.filter((b) => b.count || b.minutes).map((b) => ({
                        key: b.key,
                        cells: [
                          <button key="b" type="button" onClick={() => pick(b)} className="jkk-noscale cursor-pointer text-left text-text hover:text-accent-text">{b.full}</button>,
                          b.count, hoursLabel(b.minutes),
                        ],
                      }))}
                    />
                  </div>
                </Card>
              )}
            </div>
          </div>

          <CategorySummary rows={view.rows} actions={actions} range={range} />
        </>
      )}
    </div>
  );
}

export default memo(ReportsPage);

/** Weekday × start hour. One hue, light to dark; the number is in the cell. */
function Heatmap({ heat }: { heat: ReturnType<typeof weekdayHours> }) {
  const hours = Array.from({ length: heat.to - heat.from + 1 }, (_, i) => heat.from + i);
  return (
    <ChartCard
      title="Pola waktu mulai"
      note={heat.total ? "Hari dan jam kegiatan dimulai" : undefined}
      chart={
        !heat.total ? (
          <p className="m-0 py-8 text-center text-sm text-text-3">Belum ada jam tercatat pada rentang ini.</p>
        ) : (
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Pola waktu mulai">
            <div className="grid min-w-[420px] gap-[2px]" style={{ gridTemplateColumns: `44px repeat(${hours.length}, minmax(22px, 1fr))` }}>
              {DAYS.map((d, wd) => (
                <React.Fragment key={d}>
                  <span className="flex items-center text-xs text-text-3">{d.slice(0, 3)}</span>
                  {hours.map((h) => {
                    const n = heat.cells[wd][h];
                    const k = n / heat.max;
                    return (
                      <span
                        key={h}
                        title={`${d}, pukul ${String(h).padStart(2, "0")}.00: ${n} kegiatan`}
                        className="flex h-8 items-center justify-center rounded-[4px] text-2xs tabular-nums text-text"
                        // Capped at 65% so the count stays readable in both themes.
                        style={{ background: n ? `rgb(var(--heat-rgb) / ${0.1 + k * 0.55})` : "var(--fill)" }}
                      >
                        {n || ""}
                      </span>
                    );
                  })}
                </React.Fragment>
              ))}
              <span />
              {hours.map((h) => <span key={h} className="pt-1 text-center text-2xs tabular-nums text-text-3">{String(h).padStart(2, "0")}</span>)}
            </div>
          </div>
        )
      }
      table={
        <DataTable
          caption="Jumlah kegiatan per hari dan jam mulai"
          head={[{ label: "Hari" }, { label: "Jam tersibuk", num: true }, { label: "Kegiatan", num: true }]}
          rows={DAYS.map((d, wd) => {
            const total = heat.cells[wd].reduce((a, b) => a + b, 0);
            const best = heat.cells[wd].indexOf(Math.max(...heat.cells[wd]));
            return { key: d, cells: [d, total ? `${String(best).padStart(2, "0")}.00` : "–", total] };
          })}
        />
      }
    />
  );
}

type Col = "name" | "count" | "minutes" | "evidence" | "last";

function CategorySummary({ rows, actions, range }: { rows: CatRow[]; actions: Actions; range: RangeState }) {
  const [sort, setSort] = useState<{ by: Col; desc: boolean }>({ by: "count", desc: true });
  const val = (r: CatRow, c: Col) => (c === "evidence" ? r.withEvidence / r.count : r[c]);
  const sorted = rows.slice().sort((a, b) => {
    const x = val(a, sort.by);
    const y = val(b, sort.by);
    const d = typeof x === "string" ? x.localeCompare(y as string, "id") : x - (y as number);
    return (sort.desc ? -d : d) || a.name.localeCompare(b.name, "id");
  });
  const th = (by: Col, label: string, num = true) => (
    <th scope="col" aria-sort={sort.by === by ? (sort.desc ? "descending" : "ascending") : "none"} className={cx("whitespace-nowrap px-3 py-2 font-medium", num ? "text-right" : "pl-5 text-left")}>
      <button type="button" onClick={() => setSort({ by, desc: sort.by === by ? !sort.desc : num })} className={cx("jkk-noscale inline-flex cursor-pointer items-center gap-1 hover:text-text", sort.by === by && "text-text")}>
        {label}
        {sort.by === by && (sort.desc ? <ArrowDown aria-hidden className="h-3 w-3" /> : <ArrowUp aria-hidden className="h-3 w-3" />)}
      </button>
    </th>
  );
  return (
    <Card className="mt-4">
      <CardHeader title="Ringkasan rencana kinerja" note={`${rows.length} rencana kinerja punya kegiatan pada rentang ini`} />
      <div className="relative mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead className="border-y border-sep bg-surface-2 text-xs text-text-3">
            <tr>
              {th("name", "Rencana kinerja", false)}
              {th("count", "Kegiatan")}
              {th("minutes", "Jam")}
              {th("evidence", "Dengan bukti")}
              {th("last", "Terakhir")}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id} className="border-b border-sep last:border-0 hover:bg-fill">
                <td className="py-2.5 pl-5 pr-3">
                  <button type="button" onClick={() => actions.showJournal({ cat: r.id, range })} className="jkk-noscale flex cursor-pointer items-start gap-2 text-left text-text hover:text-accent-text">
                    <Dot color={r.color} className="mt-1.5" />
                    <span className="[overflow-wrap:anywhere]">{r.name}</span>
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.count}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.minutes ? hoursLabel(r.minutes) : "–"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.withEvidence} dari {r.count}</td>
                <td className="whitespace-nowrap px-3 py-2.5 pr-5 text-right tabular-nums text-text-2">{fmtMed(r.last)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
