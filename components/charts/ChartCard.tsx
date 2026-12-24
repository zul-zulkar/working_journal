"use client";

import React, { useState } from "react";
import type { ReactNode } from "react";
import { ChartNoAxesColumn, Table2 } from "lucide-react";
import { Card, CardHeader, IconButton, cx } from "../ui/primitives";

/** Card holding a chart and its table twin (same numbers, readable by anyone). */
export default function ChartCard({ title, note, controls, chart, table, className }: {
  title: string; note?: ReactNode; controls?: ReactNode; chart: ReactNode; table: ReactNode; className?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={cx("flex min-w-0 flex-col", className)}>
      <CardHeader title={title} note={note}>
        {controls}
        <IconButton size="sm" label={asTable ? "Tampilkan sebagai grafik" : "Tampilkan sebagai tabel"} aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
          {asTable ? <ChartNoAxesColumn className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
        </IconButton>
      </CardHeader>
      <div key={asTable ? "t" : "c"} className="jkk-fade flex-1 px-5 pb-5 pt-4">{asTable ? table : chart}</div>
    </Card>
  );
}

/** Compact data table used for chart twins and report summaries. */
export function DataTable({ head, rows, maxHeight = 280, caption }: {
  head: { label: string; num?: boolean }[]; rows: { key: string; cells: ReactNode[] }[]; maxHeight?: number; caption: string;
}) {
  return (
    <div className="relative overflow-auto" style={{ maxHeight }} tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h.label} scope="col" className={cx("sticky top-0 bg-surface pb-2 text-xs font-medium text-text-3", h.num ? "pl-4 text-right" : "text-left")}>{h.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-sep">
              {r.cells.map((c, i) => (
                <td key={i} className={cx("py-2 align-top", head[i].num ? "whitespace-nowrap pl-4 text-right tabular-nums" : "text-text")}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
