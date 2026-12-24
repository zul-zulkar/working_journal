"use client";

import React, { useEffect, useState } from "react";
import { CalendarRange, Check, ChevronDown } from "lucide-react";
import { PRESET_LABEL, currentGroup, presetRange } from "@/lib/analytics";
import type { RangePreset, RangeState } from "@/lib/analytics";
import { rangeLabel } from "@/lib/format";
import type { Activity, Group } from "@/lib/types";
import { Button, cx, inputCls } from "./primitives";
import { Popover } from "./overlays";

const PRESETS: RangePreset[] = ["week", "month", "last-month", "90", "period", "year", "all"];

/** One date-range control for dashboard, reports and the journal filter. */
export default function RangePicker({ value, onChange, activities, groups, onClear, emptyLabel, align = "end" }: {
  /** null = no range chosen (journal filter). */
  value: RangeState | null;
  onChange: (r: RangeState) => void;
  activities: Activity[];
  groups: Group[];
  onClear?: () => void;
  emptyLabel?: string;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    if (!open) return;
    setFrom(value?.from || "");
    setTo(value?.to || "");
  }, [open, value]);
  const bad = !!from && !!to && to < from;

  const pick = (preset: RangePreset) => {
    const r = presetRange(preset, activities, groups);
    if (r) onChange({ preset, ...r });
    setOpen(false);
  };
  const period = currentGroup(groups);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align={align}
      className="w-[272px] p-1"
      trigger={
        <Button icon={<CalendarRange className="h-4 w-4 text-text-3" aria-hidden />} className={cx(value && onClear && "border-accent-text text-accent-text")}>
          {value ? (value.preset === "custom" ? rangeLabel(value.from, value.to) : PRESET_LABEL[value.preset]) : emptyLabel}
          <ChevronDown className="-mr-1 h-3.5 w-3.5 text-text-3" aria-hidden />
        </Button>
      }
    >
      {PRESETS.map((p) => {
        const r = presetRange(p, activities, groups);
        if (!r) return null;
        const on = value?.preset === p;
        return (
          <button
            key={p}
            type="button"
            onClick={() => pick(p)}
            className="jkk-noscale flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-fill max-md:py-2.5"
          >
            <span className={cx("flex-1", on && "font-medium")}>
              {PRESET_LABEL[p]}
              {p === "period" && period && <span className="block text-xs font-normal text-text-3">{period.name}</span>}
            </span>
            {on && <Check className="h-4 w-4 text-accent-text" aria-label="terpilih" />}
          </button>
        );
      })}
      <form
        className="mt-1 border-t border-sep px-2 pb-1.5 pt-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!from || !to || bad) return;
          onChange({ preset: "custom", from, to });
          setOpen(false);
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-text-3">
            Dari
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={cx(inputCls, "mt-1 px-2 text-xs")} />
          </label>
          <label className="text-xs text-text-3">
            Sampai
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-invalid={bad} className={cx(inputCls, "mt-1 px-2 text-xs")} />
          </label>
        </div>
        {bad && <p role="alert" className="m-0 mt-1.5 text-xs text-danger">Tanggal akhir mendahului tanggal awal.</p>}
        <div className="mt-2 flex justify-end gap-2">
          {onClear && value && (
            <Button size="sm" variant="ghost" onClick={() => { onClear(); setOpen(false); }}>Hapus rentang</Button>
          )}
          <Button size="sm" type="submit" disabled={!from || !to || bad}>Terapkan</Button>
        </div>
      </form>
    </Popover>
  );
}
