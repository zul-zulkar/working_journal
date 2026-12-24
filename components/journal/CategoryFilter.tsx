"use client";

import React, { useMemo, useState } from "react";
import { Check, ChevronDown, Target } from "lucide-react";
import type { Activity, Category, Group } from "@/lib/types";
import { Popover } from "../ui/overlays";
import { Button, Dot, cx, inputCls } from "../ui/primitives";

/** Rencana Kinerja filter: searchable, grouped by periode, with counts. */
export default function CategoryFilter({ value, onChange, activities, categories, groups }: {
  value: string; onChange: (id: string) => void; activities: Activity[]; categories: Category[]; groups: Group[];
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const counts = useMemo(() => {
    const known = new Set(categories.map((c) => c.id));
    const n = new Map<string, number>();
    for (const a of activities) {
      const k = known.has(a.categoryId) ? a.categoryId : "none";
      n.set(k, (n.get(k) || 0) + 1);
    }
    return n;
  }, [activities, categories]);
  const sections = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const hit = categories.filter((c) => !needle || c.name.toLowerCase().includes(needle));
    const byDate = groups.slice().sort((a, b) => b.startDate.localeCompare(a.startDate));
    const known = new Set(groups.map((g) => g.id));
    return [
      ...byDate.map((g) => ({ id: g.id, name: g.name, cats: hit.filter((c) => c.groupId === g.id) })),
      { id: "", name: "Tanpa periode", cats: hit.filter((c) => !c.groupId || !known.has(c.groupId)) },
    ].filter((s) => s.cats.length);
  }, [categories, groups, q]);
  const current = categories.find((c) => c.id === value);
  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
  };
  const row = (id: string, name: string, color?: string) => (
    <button
      key={id}
      type="button"
      onClick={() => pick(id)}
      aria-pressed={value === id}
      className="jkk-noscale flex w-full cursor-pointer items-start gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-fill max-md:py-2.5"
    >
      {color && <Dot color={color} className="mt-1.5" />}
      <span className={cx("line-clamp-2 flex-1", value === id && "font-medium")}>{name}</span>
      {id !== "all" && <span className="text-xs leading-5 tabular-nums text-text-3">{counts.get(id) || 0}</span>}
      {value === id && <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" />}
    </button>
  );
  return (
    <Popover
      open={open}
      onOpenChange={(v) => { setOpen(v); setQ(""); }}
      className="flex w-[360px] max-w-[calc(100vw-24px)] flex-col p-1"
      trigger={
        <Button
          icon={current ? <Dot color={current.color} /> : <Target aria-hidden className="h-4 w-4 text-text-3" />}
          className={cx("max-w-[240px]", value !== "all" && "border-accent-text text-accent-text")}
          title={current?.name}
        >
          <span className="truncate">{current ? current.name : value === "none" ? "Tanpa Kategori" : "Rencana kinerja"}</span>
          <ChevronDown aria-hidden className="-mr-1 h-3.5 w-3.5 shrink-0 text-text-3" />
        </Button>
      }
    >
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari rencana kinerja" aria-label="Cari rencana kinerja" className={cx(inputCls, "mb-1 shrink-0")} />
      <div className="max-h-[min(360px,50vh)] overflow-y-auto overscroll-contain">
        {!q && row("all", "Semua rencana kinerja")}
        {!q && (counts.get("none") || 0) > 0 && row("none", "Tanpa Kategori", "#8e8e93")}
        {sections.map((s) => (
          <div key={s.id || "none"}>
            <p className="m-0 px-2.5 pb-1 pt-2.5 text-xs text-text-3">{s.name}</p>
            {s.cats.map((c) => row(c.id, c.name || "Tanpa nama", c.color))}
          </div>
        ))}
        {!sections.length && <p className="m-0 px-2.5 py-6 text-center text-sm text-text-3">Tidak ada yang cocok.</p>}
      </div>
    </Popover>
  );
}
