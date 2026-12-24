"use client";

import React from "react";
import { Copy, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { catById, fmtLong, rangeLabel } from "@/lib/format";
import type { Activity, Category } from "@/lib/types";
import { ModalFrame } from "../Motion";
import type { Actions } from "../types";
import { ModalBody, ModalFooter, ModalHeader } from "../ui/modal";
import { Button, IconButton } from "../ui/primitives";
import { CatTag, Thumb, imagesOf, linksOf, whenOf } from "./parts";

/** One record, read-only. The owner gets the actions; a shared link does not. */
export default function ActivityDetail({ activity: a, categories, actions, readOnly, isMobile, onClose }: {
  activity: Activity; categories: Category[]; actions: Actions; readOnly: boolean; isMobile: boolean; onClose: () => void;
}) {
  const images = imagesOf(a);
  const links = linksOf(a);
  const when = whenOf(a);
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-[116px_1fr] gap-3 py-2.5 max-md:grid-cols-[96px_1fr]">
      <dt className="text-sm text-text-3">{label}</dt>
      <dd className="m-0 min-w-0 text-sm text-text [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
  return (
    <ModalFrame isMobile={isMobile} label={`Detail kegiatan: ${a.title}`} variant="panel" width={500} onRequestClose={onClose}>
      <ModalHeader title="Detail kegiatan" onClose={onClose} />
      <ModalBody>
        <h3 className="m-0 text-xl font-semibold leading-snug tracking-[-0.015em] text-text [overflow-wrap:anywhere]">{a.title}</h3>
        <dl className="m-0 mt-4 divide-y divide-sep border-y border-sep">
          {row("Tanggal", <span className="inline-block first-letter:uppercase">{a.endDate && a.endDate !== a.startDate ? rangeLabel(a.startDate, a.endDate) : fmtLong(a.startDate)}</span>)}
          {row("Jam", when || <span className="text-text-3">Tidak diisi</span>)}
          {row("Rencana kinerja", <CatTag category={catById(categories, a.categoryId)} className="!text-text [&_.truncate]:whitespace-normal" />)}
          {a.jumlahCapaian && row("Jumlah capaian", a.jumlahCapaian)}
        </dl>
        <h4 className="m-0 mb-1.5 mt-5 text-sm font-medium text-text">Capaian</h4>
        <p className="m-0 whitespace-pre-wrap text-base leading-relaxed text-text-2 [overflow-wrap:anywhere]">{a.capaian || <span className="text-text-3">Belum diisi.</span>}</p>
        {a.uraian && (
          <>
            <h4 className="m-0 mb-1.5 mt-5 text-sm font-medium text-text">Uraian</h4>
            <p className="m-0 whitespace-pre-wrap text-base leading-relaxed text-text-2 [overflow-wrap:anywhere]">{a.uraian}</p>
          </>
        )}
        <h4 className="m-0 mb-2 mt-5 text-sm font-medium text-text">Bukti dukung</h4>
        {!images.length && !links.length && <p className="m-0 text-sm text-text-3">Belum ada bukti dukung.</p>}
        {images.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {images.map((src, i) => (
              <button key={src + i} type="button" aria-label={`Lihat gambar ${i + 1} dari ${images.length}`} onClick={() => actions.openImages(images, i, a.title)} className="relative aspect-square cursor-zoom-in overflow-hidden rounded-control border border-sep">
                <Thumb src={src} className="absolute inset-0 h-full w-full" />
              </button>
            ))}
          </div>
        )}
        {links.length > 0 && (
          <ul className="m-0 mt-2 list-none space-y-1.5 p-0">
            {links.map((l) => (
              <li key={l.id}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-control border border-sep px-3 py-2 text-sm text-accent-text no-underline hover:bg-fill">
                  <ExternalLink aria-hidden className="h-4 w-4 shrink-0" />
                  <span className="truncate">{l.name || l.url}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </ModalBody>
      {!readOnly && (
        <ModalFooter>
          <IconButton variant="danger-ghost" label="Hapus kegiatan" onClick={() => actions.remove(a.id)}><Trash2 className="h-4 w-4" /></IconButton>
          <span className="flex-1" />
          <Button icon={<Copy aria-hidden className="h-4 w-4 text-text-3" />} onClick={() => actions.duplicate(a.id)}>Duplikat</Button>
          <Button variant="primary" icon={<Pencil aria-hidden className="h-4 w-4" />} onClick={() => actions.edit(a.id)} data-autofocus>Ubah</Button>
        </ModalFooter>
      )}
    </ModalFrame>
  );
}
