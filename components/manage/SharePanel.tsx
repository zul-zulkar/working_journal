"use client";

import React from "react";
import { Copy, ExternalLink, Printer } from "lucide-react";
import { presetRange } from "@/lib/analytics";
import type { RangePreset } from "@/lib/analytics";
import { actsInRange } from "@/lib/report";
import type { ShareConfig } from "@/lib/report";
import type { Activity, Category, Group } from "@/lib/types";
import { ModalFrame } from "../Motion";
import { ModalBody, ModalFooter, ModalHeader } from "../ui/modal";
import { Button, Field, cx, inputCls } from "../ui/primitives";

const QUICK: { preset: RangePreset; label: string }[] = [
  { preset: "week", label: "Minggu ini" },
  { preset: "month", label: "Bulan ini" },
  { preset: "last-month", label: "Bulan lalu" },
  { preset: "period", label: "Periode berjalan" },
  { preset: "all", label: "Semua" },
];

export default function SharePanel({ cfg, activities, categories, groups, url, busy, error, isMobile, onChange, onRetry, onCopy, onCopied, onOpen, onPrint, onLinks, onClose }: {
  cfg: ShareConfig; activities: Activity[]; categories: Category[]; groups: Group[];
  /** "" until the signed link is ready. */
  url: string; busy: boolean; error: string | null; isMobile: boolean;
  onChange: (p: Partial<ShareConfig>) => void; onRetry: () => void; onCopy: () => void;
  /** Copied by hand from the field — recorded just the same. */
  onCopied: () => void;
  onOpen: () => void; onPrint: () => void; onLinks: () => void; onClose: () => void;
}) {
  const n = actsInRange({ activities, categories, groups }, cfg).length;
  const badRange = !!cfg.from && !!cfg.to && cfg.to < cfg.from;
  return (
    // A tap on the backdrop does not dismiss it: the panel holds a half-made
    // link and was too easy to lose.
    <ModalFrame isMobile={isMobile} label="Bagikan laporan" width={540} dismissOnBackdrop={false} onRequestClose={onClose}>
      <ModalHeader title="Bagikan laporan" note="Tautan publik hanya-baca, tanpa login" onClose={onClose} />
      {/* Pinned above the scrolling part, so the link never has to be hunted for. */}
      <div className="shrink-0 border-b border-sep bg-surface-2 px-5 py-4">
        <div className="flex gap-2">
          <input
            readOnly
            aria-label="Tautan publik"
            value={url || (busy ? "Menyiapkan tautan" : error ? "Tautan gagal dibuat" : "")}
            onFocus={(e) => url && e.currentTarget.select()}
            onCopy={onCopied}
            className={cx(inputCls, "min-w-0 flex-1 font-mono !text-xs text-text-2")}
          />
          <Button variant="primary" icon={<Copy aria-hidden className="h-4 w-4" />} disabled={!url} onClick={onCopy}>Salin</Button>
        </div>
        {error ? (
          <div role="alert" className="jkk-in mt-2 flex items-center gap-2 text-sm text-danger">
            <span className="flex-1">{error}</span>
            <Button size="sm" variant="ghost" className="!text-danger" onClick={onRetry}>Coba lagi</Button>
          </div>
        ) : (
          <p className="m-0 mt-2 text-sm text-text-2"><span className="font-medium text-text">{n} kegiatan</span> ikut dibagikan. Tautan berubah bila judul atau rentangnya diganti.</p>
        )}
      </div>
      <ModalBody className="space-y-5">
        <Field id="sh-title" label="Judul laporan">
          <input id="sh-title" value={cfg.title} onChange={(e) => onChange({ title: e.target.value })} className={inputCls} />
        </Field>
        <Field id="sh-from" label="Rentang tanggal" error={badRange ? "Tanggal akhir mendahului tanggal awal." : undefined}>
          <div className="flex items-center gap-2">
            <input id="sh-from" type="date" value={cfg.from} onChange={(e) => onChange({ from: e.target.value })} className={inputCls} />
            <span className="text-sm text-text-3">sampai</span>
            <input aria-label="Tanggal akhir" type="date" value={cfg.to} onChange={(e) => onChange({ to: e.target.value })} aria-invalid={badRange} className={inputCls} />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK.map(({ preset, label }) => {
              const r = presetRange(preset, activities, groups);
              if (!r) return null;
              const on = r.from === cfg.from && r.to === cfg.to;
              return <Button key={preset} size="sm" aria-pressed={on} className={cx(on && "!border-accent-text !text-accent-text")} onClick={() => onChange(r)}>{label}</Button>;
            })}
          </div>
        </Field>
        <div className="space-y-2 text-sm text-text-2">
          <p className="m-0">Penerima membuka kalender dan jurnal dalam mode hanya-baca, berisi kegiatan pada rentang di atas saja dan selalu mengikuti data terbaru. Rentang di tautan tidak bisa diubah penerima.</p>
          <p className="m-0">
            Tautan yang disalin atau dibuka tercatat di{" "}
            <button type="button" onClick={onLinks} className="jkk-noscale cursor-pointer text-accent-text hover:underline">Tautan Bagikan</button>
            {" "}dan bisa dicabut kapan saja.
          </p>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" icon={<Printer aria-hidden className="h-4 w-4" />} onClick={onPrint} title="Laporan ringkas untuk dicetak atau disimpan sebagai PDF">Versi cetak</Button>
        <span className="flex-1" />
        <Button icon={<ExternalLink aria-hidden className="h-4 w-4 text-text-3" />} disabled={!url} onClick={onOpen}>Buka tautan</Button>
      </ModalFooter>
    </ModalFrame>
  );
}
