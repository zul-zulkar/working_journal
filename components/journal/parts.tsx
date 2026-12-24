"use client";

import React from "react";
import { Copy, Ellipsis, Eye, Link2, Paperclip, Pencil, Search, Trash2, X } from "lucide-react";
import { durationLabel, minutesPerDay, totalMinutes } from "@/lib/analytics";
import { daysSpan, fmt, imageUrl, rangeLabel, timeLabel } from "@/lib/format";
import type { Activity, Category, EvidenceImage, EvidenceLink } from "@/lib/types";
import type { Actions } from "../types";
import { DropdownMenu, MenuItem, MenuSeparator } from "../ui/overlays";
import { Dot, IconButton, cx } from "../ui/primitives";

export const imagesOf = (a: Activity) => (a.evidence || []).filter((e): e is EvidenceImage => e.type === "image").map(imageUrl);
export const linksOf = (a: Activity) => (a.evidence || []).filter((e): e is EvidenceLink => e.type === "link");

export const dateOf = (a: Activity) => (a.endDate && a.endDate !== a.startDate ? rangeLabel(a.startDate, a.endDate) : fmt(a.startDate, { weekday: "short", day: "numeric", month: "short", year: "numeric" }));

/** "2 jam", or "2 jam × 3 hari" for a multi-day activity. */
export function durationOf(a: Activity): string {
  const min = minutesPerDay(a);
  if (!min) return "";
  const days = daysSpan(a);
  return days > 1 ? `${durationLabel(totalMinutes(a))} (${days} hari)` : durationLabel(min);
}

export function CatTag({ category, lines = 1, className }: { category?: Category; lines?: 1 | 2; className?: string }) {
  return (
    <span className={cx("flex min-w-0 items-start gap-1.5 text-text-2", className)} title={category?.name}>
      <Dot color={category?.color || "#8e8e93"} className="mt-[6px]" />
      <span className={cx("min-w-0", lines === 1 ? "truncate" : "line-clamp-2")}>{category?.name || "Tanpa Kategori"}</span>
    </span>
  );
}

/** Lazy thumbnail: only what scrolls into view is downloaded. */
export function Thumb({ src, alt = "", className }: { src: string; alt?: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- evidence comes from Blob or the Drive proxy at unknown sizes
    <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} className={cx("block bg-fill object-cover", className)} />
  );
}

export function EvidenceCell({ a, actions, size = 32 }: { a: Activity; actions: Actions; size?: number }) {
  const images = imagesOf(a);
  const links = linksOf(a);
  if (!images.length && !links.length) return <span className="text-xs text-text-3">Belum ada</span>;
  return (
    <span className="inline-flex items-center gap-2">
      {images.length > 0 && (
        <button
          type="button"
          aria-label={`Lihat ${images.length} gambar bukti untuk ${a.title}`}
          onClick={(e) => { e.stopPropagation(); actions.openImages(images, 0, a.title); }}
          className="relative cursor-zoom-in rounded-md"
          style={{ width: size, height: size }}
        >
          <Thumb src={images[0]} className="h-full w-full rounded-md border border-sep" />
          {images.length > 1 && (
            <span className="absolute -right-1.5 -top-1.5 rounded-full border border-surface bg-text px-1 text-[10px] font-medium leading-4 text-surface">{images.length}</span>
          )}
        </button>
      )}
      {links.length > 0 && (
        <span className="inline-flex items-center gap-1 text-xs text-text-3" title={links.map((l) => l.name).join(", ")}>
          <Link2 aria-hidden className="h-3.5 w-3.5" />{links.length}<span className="sr-only"> tautan</span>
        </span>
      )}
    </span>
  );
}

export function EvidenceCount({ a }: { a: Activity }) {
  const n = (a.evidence || []).length;
  return n ? <span className="inline-flex items-center gap-1" title={`${n} bukti dukung`}><Paperclip aria-hidden className="h-3 w-3" />{n}<span className="sr-only"> bukti dukung</span></span> : <span>tanpa bukti</span>;
}

export function RowMenu({ a, actions, readOnly }: { a: Activity; actions: Actions; readOnly: boolean }) {
  return (
    // Clicks inside the row's menu must not also open the row.
    <span onClick={(e) => e.stopPropagation()}>
      <DropdownMenu width={168} trigger={<IconButton size="sm" label={`Aksi untuk ${a.title}`} title="Aksi"><Ellipsis className="h-4 w-4" /></IconButton>}>
        <MenuItem icon={<Eye />} onSelect={() => actions.open(a.id)}>Lihat detail</MenuItem>
        {!readOnly && (
          <>
            <MenuItem icon={<Pencil />} onSelect={() => actions.edit(a.id)}>Ubah</MenuItem>
            <MenuItem icon={<Copy />} onSelect={() => actions.duplicate(a.id)}>Duplikat</MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger onSelect={() => actions.remove(a.id)}>Hapus</MenuItem>
          </>
        )}
      </DropdownMenu>
    </span>
  );
}

export function SearchBox({ value, busy, onChange, className }: { value: string; busy: boolean; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={cx("jkk-field relative flex h-9 items-center overflow-hidden rounded-control border border-sep-2 bg-surface shadow-card max-md:h-11", className)} role="search">
      <Search aria-hidden className="ml-2.5 h-4 w-4 shrink-0 text-text-3" />
      <input
        id="cari-kegiatan"
        type="text"
        inputMode="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape" && value) { e.preventDefault(); onChange(""); } }}
        placeholder="Cari kegiatan atau capaian"
        aria-label="Cari kegiatan, capaian, atau rencana kinerja"
        className="h-full min-w-0 flex-1 border-0 bg-transparent px-2 text-sm text-text outline-none placeholder:text-text-3 focus-visible:outline-none"
      />
      {value ? (
        <IconButton size="sm" label="Hapus pencarian" onClick={() => onChange("")} className="mr-0.5"><X className="h-4 w-4" /></IconButton>
      ) : (
        <kbd aria-hidden className="mr-2 rounded border border-sep-2 px-1.5 text-2xs text-text-3 max-md:hidden">/</kbd>
      )}
      {busy && <span aria-hidden className="absolute bottom-0 left-0 h-0.5 w-1/3 bg-accent" style={{ animation: "jkk-scan .7s linear infinite" }} />}
    </div>
  );
}

export const whenOf = (a: Activity) => [timeLabel(a), durationOf(a)].filter(Boolean).join(", ");
