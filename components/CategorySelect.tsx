"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { Category } from "@/lib/types";
import { Dot, cx } from "./ui/primitives";

// Searchable select for choosing a Rencana Kinerja (category) in the editor.
// Rendered in normal flow (the list grows the modal body) so it is never clipped
// by the modal's overflow:auto, and works well on mobile.
//
// `categories` is the list AVAILABLE for the activity's date (already filtered by
// the caller). `allCategories` resolves the selected label even when the current
// value falls outside that date's period (e.g. editing an older activity).
export default function CategorySelect({
  categories,
  value,
  onChange,
  allCategories,
  emptyHint,
  outOfRangeNote,
  id,
  invalid,
}: {
  id?: string;
  invalid?: boolean;
  categories: Category[];
  value: string;
  onChange: (id: string) => void;
  allCategories?: Category[];
  emptyHint?: string;
  /** Replaces the default out-of-range warning (e.g. when the date is still blank). */
  outOfRangeNote?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hi, setHi] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = `${id || "rk"}-list`;

  const resolveList = allCategories && allCategories.length ? allCategories : categories;
  const selected = resolveList.find((c) => c.id === value) || null;
  // The chosen Rencana Kinerja is set but not valid for the current date range.
  const outOfRange = !!selected && !categories.some((c) => c.id === selected.id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // The search field and the button swap places. Hand focus over in the same
  // commit, so no keystroke falls in between (and iOS opens its keyboard).
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (open) {
      setQuery("");
      setHi(0);
      inputRef.current?.focus();
    } else if (refocus.current) {
      refocus.current = false;
      buttonRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => setHi(0), [query]);

  const close = () => {
    refocus.current = true;
    setOpen(false);
  };
  const pick = (id: string) => {
    onChange(id);
    close();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[hi]) pick(filtered[hi].id);
    }
  };
  useEffect(() => {
    if (open) document.getElementById(`${listId}-${hi}`)?.scrollIntoView({ block: "nearest" });
  }, [hi, open, listId]);

  return (
    <div ref={wrapRef} className="relative">
      {!open && (
        <button
          ref={buttonRef}
          id={id}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={false}
          aria-invalid={invalid}
          aria-describedby={invalid && id ? `${id}-msg` : undefined}
          onClick={() => setOpen(true)}
          className="jkk-field jkk-noscale flex min-h-9 w-full cursor-pointer items-start gap-2 rounded-control border border-sep-2 bg-surface px-3 py-2 text-left text-sm max-md:min-h-11 max-md:py-3"
        >
          {selected && <Dot color={selected.color} className="mt-1.5" />}
          <span className={cx("min-w-0 flex-1 [overflow-wrap:anywhere]", selected ? "text-text" : "text-text-3")}>
            {selected ? selected.name : "Pilih rencana kinerja"}
          </span>
          <ChevronDown aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-text-3" />
        </button>
      )}
      {!open && outOfRange && (
        <p className={cx("jkk-in m-0 mt-1.5 text-xs", outOfRangeNote ? "text-text-3" : "text-warn")}>
          {outOfRangeNote || "Rencana kinerja ini di luar periode tanggal kegiatan. Ubah tanggal atau pilih yang lain."}
        </p>
      )}
      {open && (
        <div className="jkk-drop overflow-hidden rounded-control border border-accent-text bg-surface shadow-pop">
          <div className="flex items-center gap-2 border-b border-sep px-3">
            <Search aria-hidden className="h-4 w-4 shrink-0 text-text-3" />
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={filtered.length ? `${listId}-${hi}` : undefined}
              aria-label="Cari rencana kinerja"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKey}
              placeholder="Cari rencana kinerja"
              className="h-10 min-w-0 flex-1 border-0 bg-transparent text-sm text-text outline-none placeholder:text-text-3 focus-visible:outline-none"
            />
          </div>
          <div id={listId} role="listbox" aria-label="Rencana kinerja" className="max-h-60 overflow-y-auto overscroll-contain p-1">
            {filtered.length === 0 ? (
              <p className="m-0 px-2.5 py-4 text-sm text-text-3">
                {categories.length === 0
                  ? emptyHint || "Tidak ada rencana kinerja untuk tanggal ini. Atur di halaman Rencana Kinerja."
                  : "Tidak ada yang cocok."}
              </p>
            ) : (
              filtered.map((c, i) => {
                const active = c.id === value;
                return (
                  <div
                    key={c.id}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={active}
                    onMouseMove={() => i !== hi && setHi(i)}
                    onClick={() => pick(c.id)}
                    className={cx("flex cursor-pointer items-start gap-2 rounded-md px-2.5 py-2 text-sm text-text max-md:py-2.5", i === hi && "bg-fill", active && "font-medium")}
                  >
                    <Dot color={c.color} className="mt-1.5" />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.name}</span>
                    {active && <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" />}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
