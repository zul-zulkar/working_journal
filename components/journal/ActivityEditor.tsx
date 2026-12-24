"use client";

import React, { useState } from "react";
import { Copy, FileText, ImagePlus, Link2, LoaderCircle, Trash2, X } from "lucide-react";
import { durationLabel, minutesPerDay } from "@/lib/analytics";
import { categoriesInRange, daysSpan, imageUrl, isNotulen } from "@/lib/format";
import type { Category, EvidenceImage, Group } from "@/lib/types";
import CategorySelect from "../CategorySelect";
import { Collapse, ModalFrame } from "../Motion";
import type { FormErrors, FormState } from "../types";
import { ModalBody, ModalFooter, ModalHeader } from "../ui/modal";
import { Button, Field, IconButton, Switch, cx, fieldCls, inputCls } from "../ui/primitives";
import { Thumb } from "./parts";

export default function ActivityEditor(p: {
  form: FormState;
  errors: FormErrors;
  editing: boolean;
  draftNote: "resumed" | "available" | null;
  /** Files still uploading. */
  uploads: number;
  categories: Category[];
  groups: Group[];
  isMobile: boolean;
  onChange: (patch: Partial<FormState>) => void;
  onSubmit: () => void;
  /** Returns false when the editor stays open (it asked first). */
  onClose: () => boolean | void;
  onDelete: () => void;
  onDuplicate: () => void;
  onAddLink: () => void;
  onAddImages: (files: File[]) => void;
  onAddNotulen: (file: File) => void;
  onOpenImage: (images: string[], index: number, title: string) => void;
  onManage: () => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
}) {
  const { form: f, errors, onChange } = p;
  const [dropping, setDropping] = useState(false);
  // Only Rencana Kinerja whose periode covers the date can be picked.
  const available = categoriesInRange(p.categories, p.groups, f.startDate, f.isRange ? f.endDate : f.startDate);
  const min = f.hasTime ? minutesPerDay(f) : 0;
  const days = f.isRange && f.endDate > f.startDate ? daysSpan(f) : 1;
  const badTime = f.hasTime && !!f.startTime && !!f.endTime && !min;
  const images = f.evidence.filter((e): e is EvidenceImage => e.type === "image");
  const notulen = f.evidence.find(isNotulen);
  const evidence = f.evidence.filter((e) => !isNotulen(e));
  const removeEvidence = (id: string) => onChange({ evidence: f.evidence.filter((x) => x.id !== id) });
  const invalid = (k: keyof FormErrors) => (errors[k] ? { "aria-invalid": true, "aria-describedby": `f-${k}-msg` } : {});
  const title = p.editing ? "Ubah kegiatan" : f.isDuplicate ? "Duplikat kegiatan" : "Kegiatan baru";

  return (
    <ModalFrame isMobile={p.isMobile} label={title} variant="panel" width={540} onRequestClose={p.onClose}>
      <ModalHeader title={title} onClose={() => p.onClose()} />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          p.onSubmit();
        }}
        // Ctrl/⌘+Enter saves from anywhere, the multi-line field included.
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            p.onSubmit();
          }
        }}
      >
        <ModalBody className="space-y-5">
          {p.draftNote && (
            <div className="jkk-in flex items-center gap-2 rounded-control bg-fill py-1.5 pl-3 pr-1.5 text-sm text-text-2">
              <span className="flex-1">{p.draftNote === "resumed" ? "Melanjutkan draf yang belum disimpan." : "Ada draf yang belum disimpan."}</span>
              {p.draftNote === "resumed" ? (
                <Button size="sm" variant="ghost" className="!text-accent-text" onClick={p.onDiscardDraft}>Mulai kosong</Button>
              ) : (
                <Button size="sm" variant="ghost" className="!text-accent-text" onClick={p.onResumeDraft}>Buka draf</Button>
              )}
            </div>
          )}

          <Field id="f-title" label="Kegiatan" required error={errors.title}>
            <input id="f-title" data-autofocus value={f.title} onChange={(e) => onChange({ title: e.target.value })} placeholder="Nama kegiatan" autoComplete="off" className={inputCls} {...invalid("title")} />
          </Field>

          <Field
            id="f-startDate"
            label="Tanggal"
            required
            error={errors.startDate}
            hint={f.isDuplicate && !f.startDate ? "Isi tanggal untuk salinan ini." : undefined}
            action={<Switch label="Beberapa hari" checked={f.isRange} onChange={(isRange) => onChange({ isRange, endDate: f.startDate })} />}
          >
            <div className="flex items-center gap-2">
              <input
                id="f-startDate"
                type="date"
                value={f.startDate}
                onChange={(e) => {
                  const v = e.target.value;
                  onChange({ startDate: v, endDate: !f.isRange || f.endDate < v ? v : f.endDate });
                }}
                className={inputCls}
                {...invalid("startDate")}
              />
              {f.isRange && (
                <>
                  <span className="text-sm text-text-3">sampai</span>
                  <input id="f-endDate" aria-label="Tanggal selesai" type="date" min={f.startDate || undefined} value={f.endDate} onChange={(e) => onChange({ endDate: e.target.value })} className={inputCls} {...invalid("endDate")} />
                </>
              )}
            </div>
            {errors.endDate && <p id="f-endDate-msg" role="alert" className="jkk-in m-0 mt-1.5 text-xs text-danger">{errors.endDate}</p>}
          </Field>

          <div>
            <div className="flex min-h-5 items-center justify-between gap-3">
              <span className="text-sm font-medium text-text">Jam<span className="ml-1.5 font-normal text-text-3">opsional</span></span>
              <Switch label="Isi jam" checked={f.hasTime} onChange={(hasTime) => onChange({ hasTime })} />
            </div>
            <Collapse open={f.hasTime}>
              <div className="flex items-center gap-2 pt-1.5">
                <input id="f-startTime" aria-label="Jam mulai" type="time" value={f.startTime} onChange={(e) => onChange({ startTime: e.target.value })} className={inputCls} {...invalid("startTime")} />
                <span className="text-sm text-text-3">sampai</span>
                <input id="f-endTime" aria-label="Jam selesai" type="time" value={f.endTime} onChange={(e) => onChange({ endTime: e.target.value })} className={inputCls} />
              </div>
              {errors.startTime ? (
                <p id="f-startTime-msg" role="alert" className="m-0 mt-1.5 text-xs text-danger">{errors.startTime}</p>
              ) : badTime ? (
                <p role="status" className="m-0 mt-1.5 text-xs text-warn">Jam selesai tidak setelah jam mulai, jadi durasinya tidak ikut dihitung.</p>
              ) : (
                <p role="status" className="m-0 mt-1.5 text-xs text-text-3">
                  {min ? `Durasi ${durationLabel(min)}${days > 1 ? ` per hari, ${durationLabel(min * days)} selama ${days} hari` : ""}` : "Durasi dihitung otomatis dari jam mulai dan selesai."}
                </p>
              )}
            </Collapse>
          </div>

          <Field
            id="f-categoryId"
            label="Rencana kinerja"
            required
            error={errors.categoryId}
            action={<button type="button" onClick={p.onManage} className="jkk-noscale cursor-pointer text-sm text-accent-text hover:underline">Kelola</button>}
          >
            <CategorySelect
              id="f-categoryId"
              invalid={!!errors.categoryId}
              categories={available}
              allCategories={p.categories}
              value={f.categoryId}
              onChange={(categoryId) => onChange({ categoryId })}
              outOfRangeNote={f.startDate ? undefined : "Disalin dari kegiatan asal. Isi tanggal untuk memastikan periodenya cocok."}
              emptyHint={
                !f.startDate
                  ? "Isi tanggal dulu. Pilihan rencana kinerja mengikuti periode tanggalnya."
                  : !p.groups.length
                    ? "Belum ada periode. Buat periode dan rencana kinerjanya lewat Kelola."
                    : "Tidak ada rencana kinerja untuk tanggal ini. Ubah tanggal, atau tetapkan rencana kinerja ke periode ini lewat Kelola."
              }
            />
          </Field>

          <Field id="f-capaian" label="Capaian" optional>
            <textarea id="f-capaian" value={f.capaian} onChange={(e) => onChange({ capaian: e.target.value })} rows={4} placeholder="Hasil atau capaian pekerjaan" className={cx(fieldCls, "px-3 py-2 leading-relaxed")} />
          </Field>

          <Field id="f-uraian" label="Uraian" optional>
            <textarea id="f-uraian" value={f.uraian} onChange={(e) => onChange({ uraian: e.target.value })} rows={3} placeholder="Rincian pelaksanaan, kendala, atau poin penting" className={cx(fieldCls, "px-3 py-2 leading-relaxed")} />
          </Field>

          <Field id="f-jumlahCapaian" label="Jumlah capaian" optional error={errors.jumlahCapaian} hint="Angka hasil kegiatan ini, misalnya jumlah dokumen atau responden.">
            <input id="f-jumlahCapaian" type="text" inputMode="decimal" value={f.jumlahCapaian} onChange={(e) => onChange({ jumlahCapaian: e.target.value })} placeholder="misalnya 12" autoComplete="off" className={inputCls} {...invalid("jumlahCapaian")} />
          </Field>

          <Field id="f-link" label="Bukti dukung" optional error={errors.link}>
            <div className="flex gap-2">
              <input
                id="f-link"
                type="text"
                inputMode="url"
                value={f.linkDraft}
                onChange={(e) => onChange({ linkDraft: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.ctrlKey || e.metaKey) return;
                  e.preventDefault();
                  p.onAddLink();
                }}
                placeholder="Tempel tautan, misalnya Google Drive"
                autoComplete="off"
                className={inputCls}
                {...invalid("link")}
              />
              <Button onClick={p.onAddLink} disabled={!f.linkDraft.trim()}>Tambah</Button>
            </div>
            <label
              onDragOver={(e) => { e.preventDefault(); setDropping(true); }}
              onDragLeave={() => setDropping(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDropping(false);
                p.onAddImages(Array.from(e.dataTransfer.files).filter((x) => x.type.startsWith("image/")));
              }}
              className={cx(
                "mt-2 flex cursor-pointer items-center justify-center gap-2.5 rounded-control border border-dashed px-3 py-3.5 text-sm text-text-2 transition-colors focus-within:border-accent-text hover:bg-fill",
                dropping ? "border-accent-text bg-accent-soft" : "border-sep-2",
              )}
            >
              <ImagePlus aria-hidden className="h-[18px] w-[18px] text-text-3" />
              <span>Pilih gambar<span className="text-text-3 max-md:hidden">, tarik ke sini, atau tempel dengan Ctrl+V</span></span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  p.onAddImages(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </label>
            {(evidence.length > 0 || p.uploads > 0) && (
              <ul className="m-0 mt-2 list-none space-y-1.5 p-0">
                {evidence.map((ev) => (
                  <li key={ev.id} className="jkk-in flex items-center gap-3 rounded-control border border-sep py-1.5 pl-1.5 pr-1">
                    {ev.type === "image" ? (
                      <button type="button" aria-label={`Lihat ${ev.name || "gambar"}`} onClick={() => p.onOpenImage(images.map(imageUrl), images.indexOf(ev), f.title || "Bukti dukung")} className="h-10 w-10 shrink-0 cursor-zoom-in">
                        <Thumb src={imageUrl(ev)} className="h-10 w-10 rounded-md" />
                      </button>
                    ) : (
                      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-fill text-text-3"><Link2 className="h-4 w-4" /></span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm text-text-2" title={ev.type === "link" ? ev.url : ev.name}>{ev.type === "link" ? ev.name || ev.url : ev.name || "Gambar"}</span>
                    <IconButton size="sm" label={`Hapus ${ev.name || "bukti"}`} onClick={() => removeEvidence(ev.id)}><X className="h-4 w-4" /></IconButton>
                  </li>
                ))}
                {p.uploads > 0 && (
                  <li role="status" className="jkk-in flex items-center gap-3 rounded-control border border-sep px-3 py-3 text-sm text-text-2">
                    <LoaderCircle aria-hidden className="jkk-spinner h-4 w-4 animate-spin text-accent-text" />
                    Mengunggah {p.uploads} berkas
                  </li>
                )}
              </ul>
            )}
          </Field>

          <Field id="f-notulen" label="Notulen" optional hint={notulen ? undefined : "Satu berkas PDF, maksimal 4 MB."}>
            {notulen ? (
              <div className="jkk-in flex items-center gap-3 rounded-control border border-sep py-1.5 pl-1.5 pr-1">
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-fill text-text-3"><FileText className="h-4 w-4" /></span>
                <a href={notulen.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm text-accent-text" title={notulen.name}>{notulen.name}</a>
                <IconButton size="sm" label="Hapus notulen" onClick={() => removeEvidence(notulen.id)}><X className="h-4 w-4" /></IconButton>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2.5 rounded-control border border-dashed border-sep-2 px-3 py-3.5 text-sm text-text-2 transition-colors focus-within:border-accent-text hover:bg-fill">
                <FileText aria-hidden className="h-[18px] w-[18px] text-text-3" />
                <span>Pilih berkas PDF</span>
                <input
                  id="f-notulen"
                  type="file"
                  accept="application/pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) p.onAddNotulen(file);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </Field>
        </ModalBody>
        <ModalFooter>
          {p.editing && (
            <>
              <IconButton variant="danger-ghost" label="Hapus kegiatan" onClick={p.onDelete}><Trash2 className="h-4 w-4" /></IconButton>
              <IconButton label="Duplikat kegiatan" onClick={p.onDuplicate}><Copy className="h-4 w-4" /></IconButton>
            </>
          )}
          <span className="flex-1" />
          <Button onClick={() => p.onClose()}>Batal</Button>
          <Button type="submit" variant="primary" disabled={p.uploads > 0} title="Ctrl+Enter">{p.uploads > 0 ? "Mengunggah" : p.editing ? "Simpan perubahan" : "Simpan"}</Button>
        </ModalFooter>
      </form>
    </ModalFrame>
  );
}
