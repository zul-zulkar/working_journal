"use client";

import React, { memo, useMemo } from "react";
import type { ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Download, LayoutGrid, List, NotebookPen, Plus, SearchX, Table2, X } from "lucide-react";
import { PRESET_LABEL, totalMinutes } from "@/lib/analytics";
import type { RangeState } from "@/lib/analytics";
import { COMPLETENESS_LABEL, activeFilterCount, applyFilters, catMap, pageWindow, paginate, sortActivities } from "@/lib/filters";
import type { Completeness, Page, Sort } from "@/lib/filters";
import { fmt, rangeLabel, timeLabel } from "@/lib/format";
import type { JournalView } from "@/lib/prefs";
import type { Activity, Category, Group } from "@/lib/types";
import { Segmented } from "../Motion";
import type { Actions } from "../types";
import RangePicker from "../ui/RangePicker";
import { DropdownMenu, MenuItem } from "../ui/overlays";
import { Button, Card, EmptyState, IconButton, PageHeader, cx, fieldCls } from "../ui/primitives";
import CategoryFilter from "./CategoryFilter";
import { CatTag, EvidenceCell, EvidenceCount, RowMenu, SearchBox, Thumb, dateOf, durationOf, imagesOf, whenOf } from "./parts";

const SORT_LABEL: Partial<Record<Sort, string>> = {
  "date-desc": "Tanggal terbaru",
  "date-asc": "Tanggal terlama",
  title: "Nama kegiatan A–Z",
  cat: "Rencana kinerja A–Z",
  "duration-desc": "Durasi terlama",
};
const VIEWS: { value: JournalView; label: ReactNode; title: string }[] = [
  { value: "table", label: <Table2 aria-hidden className="h-4 w-4" />, title: "Tabel" },
  { value: "list", label: <List aria-hidden className="h-4 w-4" />, title: "Daftar" },
  { value: "grid", label: <LayoutGrid aria-hidden className="h-4 w-4" />, title: "Galeri" },
];
const selectCls = cx(fieldCls, "h-9 !w-auto max-md:min-w-[150px] max-md:flex-1 cursor-pointer pl-3 pr-2 shadow-card max-md:h-11");

type Props = {
  activities: Activity[]; categories: Category[]; groups: Group[]; actions: Actions;
  view: JournalView; sort: Sort; page: number; pageSize: number;
  search: string; searching: boolean; query: string; cat: string; completeness: Completeness; range: RangeState | null;
  recentId: string | null; readOnly: boolean; isMobile: boolean;
};

function JournalPage(p: Props) {
  const { activities, categories, groups, actions, query, cat, completeness, range, sort } = p;
  const cats = useMemo(() => catMap(categories), [categories]);
  const from = range?.from || "";
  const to = range?.to || "";
  const rows = useMemo(
    () => sortActivities(applyFilters(activities, { q: query, cat, completeness, from, to }, cats), sort, cats, totalMinutes),
    [activities, cats, query, cat, completeness, from, to, sort],
  );
  const pg = paginate(rows, p.page, p.pageSize);
  const filters = activeFilterCount({ q: "", cat, completeness, from, to });
  const narrowed = filters > 0 || !!query;
  // A wide table does not fit a phone; the list carries the same facts there.
  const view: JournalView = p.isMobile && p.view === "table" ? "list" : p.view;
  // Rows animate in / out only while the same page stays on screen.
  const sig = [view, pg.page, p.pageSize, sort, query, cat, completeness, from, to].join("|");
  const body = { rows: pg.items, cats, actions, readOnly: p.readOnly, recentId: p.recentId, sig };

  return (
    <div className="mx-auto w-full max-w-[1280px]">
      <PageHeader title="Jurnal Kegiatan" note={narrowed ? `${rows.length} dari ${activities.length} kegiatan` : `${activities.length} kegiatan`}>
        <DropdownMenu width={236} trigger={<Button icon={<Download aria-hidden className="h-4 w-4 text-text-3" />}>Ekspor</Button>}>
          <MenuItem icon={<Download />} disabled={!rows.length} onSelect={() => actions.exportCsv(rows.map((a) => a.id))}>
            CSV, {narrowed ? `${rows.length} yang tampil` : "semua kegiatan"}
          </MenuItem>
          {!p.readOnly && <MenuItem icon={<Download />} onSelect={actions.exportExcel}>Excel seluruh jurnal</MenuItem>}
        </DropdownMenu>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchBox value={p.search} busy={p.searching} onChange={actions.setSearch} className="min-w-[220px] flex-1 max-md:-order-2 md:max-w-[320px]" />
        <CategoryFilter value={cat} onChange={(v) => actions.setFilter({ cat: v })} activities={activities} categories={categories} groups={groups} />
        <RangePicker value={range} onChange={(r) => actions.setFilter({ range: r })} onClear={() => actions.setFilter({ range: null })} emptyLabel="Tanggal" activities={activities} groups={groups} align="start" />
        <select aria-label="Kelengkapan" value={completeness} onChange={(e) => actions.setFilter({ completeness: e.target.value as Completeness })} className={cx(selectCls, completeness !== "all" && "!border-accent-text text-accent-text")}>
          {(Object.keys(COMPLETENESS_LABEL) as Completeness[]).map((k) => <option key={k} value={k}>{COMPLETENESS_LABEL[k]}</option>)}
        </select>
        {narrowed && <Button variant="ghost" icon={<X aria-hidden className="h-4 w-4" />} onClick={actions.clearFilters}>Hapus filter</Button>}
        <span className="flex-1 max-md:hidden" />
        {(view !== "table" || p.isMobile) && (
          <select aria-label="Urutkan" value={sort} onChange={(e) => actions.setSort(e.target.value as Sort)} className={selectCls}>
            {!SORT_LABEL[sort] && <option value={sort}>Urutan kolom</option>}
            {(Object.keys(SORT_LABEL) as Sort[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
          </select>
        )}
        <Segmented label="Tampilan" options={p.isMobile ? VIEWS.slice(1) : VIEWS} value={view} onChange={actions.setView} className="max-md:-order-1" />
      </div>

      <p role="status" className="sr-only">{rows.length} kegiatan{narrowed ? " cocok dengan filter" : ""}</p>
      {!rows.length ? (
        <Card>
          {!activities.length ? (
            <EmptyState icon={<NotebookPen />} title="Belum ada kegiatan" body={p.readOnly ? "Rentang yang dibagikan belum berisi kegiatan." : "Kegiatan yang dicatat tampil di sini."}>
              {!p.readOnly && <Button variant="primary" icon={<Plus aria-hidden className="h-4 w-4" />} onClick={() => actions.create()}>Catat kegiatan</Button>}
            </EmptyState>
          ) : (
            <EmptyState
              icon={<SearchX />}
              title="Tidak ada yang cocok"
              body={[query && `pencarian “${query}”`, cat !== "all" && "rencana kinerja", completeness !== "all" && COMPLETENESS_LABEL[completeness].toLowerCase(), range && (range.preset === "custom" ? rangeLabel(range.from, range.to) : PRESET_LABEL[range.preset].toLowerCase())].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase()) + "."}
            >
              <Button onClick={actions.clearFilters}>Hapus filter</Button>
            </EmptyState>
          )}
        </Card>
      ) : (
        <>
          {view === "table" && <TableView {...body} sort={sort} />}
          {view === "list" && <ListView {...body} byDate={sort.startsWith("date")} />}
          {view === "grid" && <GridView {...body} />}
          <Pager pg={pg} size={p.pageSize} actions={actions} />
        </>
      )}
    </div>
  );
}

export default memo(JournalPage);

type BodyProps = { rows: Activity[]; cats: Map<string, Category>; actions: Actions; readOnly: boolean; recentId: string | null; sig: string };
const ROW_ANIM = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.2 } };

/** Rows open on click, except when the click ends a text selection. */
const openRow = (actions: Actions, id: string) => () => {
  if (!window.getSelection()?.toString()) actions.open(id);
};

function TableView({ rows, cats, actions, readOnly, recentId, sig, sort }: BodyProps & { sort: Sort }) {
  const key = sort.replace(/-(asc|desc)$/, "");
  const desc = sort.endsWith("-desc");
  const th = (k: string, label: string, cls = "") => {
    const on = key === k;
    const asc = (k === "date" ? "date-asc" : k) as Sort;
    const next = on ? (desc ? asc : (`${k}-desc` as Sort)) : k === "date" || k === "duration" ? (`${k}-desc` as Sort) : asc;
    const Icon = !on ? ChevronsUpDown : desc ? ArrowDown : ArrowUp;
    return (
      <th scope="col" aria-sort={on ? (desc ? "descending" : "ascending") : "none"} className={cx("px-3 py-2 text-left font-medium first:pl-5", cls)}>
        <button type="button" onClick={() => actions.setSort(next)} className={cx("jkk-noscale group inline-flex cursor-pointer items-center gap-1 hover:text-text", on && "text-text")}>
          {label}
          <Icon aria-hidden className={cx("h-3 w-3", !on && "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100")} />
        </button>
      </th>
    );
  };
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[900px] table-fixed border-collapse text-sm">
        <thead className="border-b border-sep bg-surface-2 text-xs text-text-3">
          <tr>
            {th("date", "Tanggal", "w-[148px]")}
            {th("title", "Kegiatan")}
            {th("cat", "Rencana kinerja", "w-[25%]")}
            {th("time", "Jam", "w-[112px]")}
            {th("duration", "Durasi", "w-[116px]")}
            <th scope="col" className="w-[92px] px-3 py-2 text-left font-medium">Bukti</th>
            <th scope="col" className="w-[52px]"><span className="sr-only">Aksi</span></th>
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false} key={sig}>
            {rows.map((a) => (
              <m.tr key={a.id} {...ROW_ANIM} onClick={openRow(actions, a.id)} className={cx("jkk-table-row cursor-pointer border-b border-sep last:border-0", a.id === recentId && "jkk-recent")}>
                <td className="py-2.5 pl-5 pr-3 align-top tabular-nums text-text-2">{dateOf(a)}</td>
                <td className="px-3 py-2.5 align-top">
                  {/* The keyboard way into the row. */}
                  <button type="button" onClick={(e) => { e.stopPropagation(); actions.open(a.id); }} className="jkk-noscale line-clamp-2 cursor-pointer text-left font-medium text-text">{a.title}</button>
                  {a.capaian && <span className="mt-0.5 line-clamp-1 text-xs text-text-3">{a.capaian}</span>}
                </td>
                <td className="px-3 py-2.5 align-top"><CatTag category={cats.get(a.categoryId)} lines={2} /></td>
                <td className="px-3 py-2.5 align-top tabular-nums text-text-2">{timeLabel(a) || "–"}</td>
                <td className="px-3 py-2.5 align-top tabular-nums text-text-2">{durationOf(a) || "–"}</td>
                <td className="px-3 py-1.5 align-top"><EvidenceCell a={a} actions={actions} /></td>
                <td className="py-1.5 pr-2 align-top"><RowMenu a={a} actions={actions} readOnly={readOnly} /></td>
              </m.tr>
            ))}
          </AnimatePresence>
        </tbody>
      </table>
    </Card>
  );
}

function ListView({ rows, cats, actions, readOnly, recentId, sig, byDate }: BodyProps & { byDate: boolean }) {
  // One block per date while the list runs in date order; one block otherwise.
  const blocks: { key: string; items: Activity[] }[] = [];
  for (const a of rows) {
    const key = byDate ? a.startDate : "";
    const last = blocks[blocks.length - 1];
    if (last && last.key === key) last.items.push(a);
    else blocks.push({ key, items: [a] });
  }
  return (
    <div className="space-y-5">
      {blocks.map((b) => (
        <section key={b.key || "all"}>
          {b.key && <h2 className="m-0 mb-2 px-1 text-sm font-medium text-text-2 first-letter:uppercase">{fmt(b.key, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2>}
          <Card>
            <ul className="m-0 list-none p-0">
              <AnimatePresence initial={false} key={sig}>
                {b.items.map((a) => {
                  const when = whenOf(a);
                  const multi = !!a.endDate && a.endDate !== a.startDate;
                  return (
                    <m.li key={a.id} {...ROW_ANIM} onClick={openRow(actions, a.id)} className={cx("jkk-table-row flex cursor-pointer items-start gap-3 border-b border-sep py-3 pl-4 pr-2 last:border-0", a.id === recentId && "jkk-recent")}>
                      <div className="min-w-0 flex-1">
                        <button type="button" onClick={(e) => { e.stopPropagation(); actions.open(a.id); }} className="jkk-noscale line-clamp-2 cursor-pointer text-left text-base font-medium text-text">{a.title}</button>
                        {a.capaian && <p className="m-0 mt-0.5 line-clamp-2 text-sm text-text-2">{a.capaian}</p>}
                        <CatTag category={cats.get(a.categoryId)} className="mt-1.5 text-xs [&>span:first-child]:mt-1" />
                        <p className="m-0 mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums text-text-3">
                          {(!byDate || multi) && <span>{dateOf(a)}</span>}
                          <span>{when || "tanpa jam"}</span>
                          <EvidenceCount a={a} />
                        </p>
                      </div>
                      {imagesOf(a).length > 0 && <EvidenceCell a={{ ...a, evidence: a.evidence.filter((e) => e.type === "image") }} actions={actions} size={52} />}
                      <RowMenu a={a} actions={actions} readOnly={readOnly} />
                    </m.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </Card>
        </section>
      ))}
    </div>
  );
}

function GridView({ rows, cats, actions, readOnly, recentId, sig }: BodyProps) {
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4 p-0 max-md:grid-cols-2 max-md:gap-3 max-[420px]:grid-cols-1">
      <AnimatePresence initial={false} key={sig}>
        {rows.map((a) => {
          const images = imagesOf(a);
          return (
            <m.li key={a.id} {...ROW_ANIM} onClick={openRow(actions, a.id)} className={cx("jkk-card flex cursor-pointer flex-col overflow-hidden rounded-card border border-sep bg-surface shadow-card", a.id === recentId && "jkk-recent")}>
              {images.length ? (
                <button type="button" aria-label={`Lihat ${images.length} gambar bukti untuk ${a.title}`} onClick={(e) => { e.stopPropagation(); actions.openImages(images, 0, a.title); }} className="jkk-noscale relative block aspect-[16/10] w-full cursor-zoom-in">
                  <Thumb src={images[0]} className="absolute inset-0 h-full w-full" />
                  {images.length > 1 && <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 text-xs text-white">{images.length} gambar</span>}
                </button>
              ) : (
                <div className="flex aspect-[16/10] items-center justify-center border-b border-sep bg-surface-2 text-xs text-text-3">{(a.evidence || []).length ? "Bukti berupa tautan" : "Tanpa bukti"}</div>
              )}
              <div className="flex flex-1 flex-col gap-1.5 py-3 pl-4 pr-2">
                <div className="flex items-start gap-1">
                  <button type="button" onClick={(e) => { e.stopPropagation(); actions.open(a.id); }} className="jkk-noscale line-clamp-2 min-w-0 flex-1 cursor-pointer text-left text-sm font-medium text-text">{a.title}</button>
                  <span className="-mt-1"><RowMenu a={a} actions={actions} readOnly={readOnly} /></span>
                </div>
                <CatTag category={cats.get(a.categoryId)} className="pr-2 text-xs [&>span:first-child]:mt-1" />
                <p className="m-0 mt-auto pt-1 text-xs tabular-nums text-text-3">{[dateOf(a), timeLabel(a)].filter(Boolean).join(", ")}</p>
              </div>
            </m.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

function Pager({ pg, size, actions }: { pg: Page<Activity>; size: number; actions: Actions }) {
  const go = (n: number) => {
    actions.setPage(n);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-text-2">
      <div className="flex items-center gap-3">
        <span className="tabular-nums">{pg.from}–{pg.to} dari {pg.total}</span>
        <label className="flex items-center gap-2 max-md:hidden">
          <span className="text-text-3">Baris</span>
          <select value={size} onChange={(e) => actions.setPageSize(Number(e.target.value))} className={cx(fieldCls, "h-8 !w-auto cursor-pointer px-2")}>
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      {pg.pages > 1 && (
        <nav aria-label="Halaman" className="flex items-center gap-1">
          <IconButton size="sm" label="Halaman sebelumnya" disabled={pg.page <= 1} onClick={() => go(pg.page - 1)}><ChevronLeft className="h-4 w-4" /></IconButton>
          {pageWindow(pg.page, pg.pages).map((n, i) =>
            n ? (
              <button
                key={n}
                type="button"
                aria-label={`Halaman ${n}`}
                aria-current={n === pg.page ? "page" : undefined}
                onClick={() => go(n)}
                className={cx("h-8 min-w-8 cursor-pointer rounded-control px-2 text-sm tabular-nums max-md:h-10 max-md:min-w-9", n === pg.page ? "bg-fill-2 font-medium text-text" : "text-text-2 hover:bg-fill")}
              >
                {n}
              </button>
            ) : (
              <span key={`gap${i}`} aria-hidden className="px-1 text-text-3">…</span>
            ),
          )}
          <IconButton size="sm" label="Halaman berikutnya" disabled={pg.page >= pg.pages} onClick={() => go(pg.page + 1)}><ChevronRight className="h-4 w-4" /></IconButton>
        </nav>
      )}
    </div>
  );
}
