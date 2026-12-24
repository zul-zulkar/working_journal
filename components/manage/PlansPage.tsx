"use client";

import React, { memo, useMemo } from "react";
import { CalendarRange, ChevronRight, Ellipsis, Pencil, Plus, Target, Trash2 } from "lucide-react";
import { PALETTE, fmtMed, groupById, rangeLabel, todayISO } from "@/lib/format";
import type { Activity, Category, Group } from "@/lib/types";
import { ModalFrame } from "../Motion";
import type { Actions, CatDraft, GroupDraft } from "../types";
import { ModalBody, ModalFooter, ModalHeader } from "../ui/modal";
import { DropdownMenu, MenuItem, MenuSeparator } from "../ui/overlays";
import { Badge, Button, Card, Dot, EmptyState, Field, IconButton, PageHeader, cx, fieldCls, inputCls } from "../ui/primitives";

const byStart = (a: Group, b: Group) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0);

function Plans({ activities, categories, groups, actions }: { activities: Activity[]; categories: Category[]; groups: Group[]; actions: Actions }) {
  // One pass over the journal: count / evidence / last date per Rencana Kinerja.
  const stats = useMemo(() => {
    const m = new Map<string, { n: number; ev: number; last: string }>();
    for (const a of activities) {
      const s = m.get(a.categoryId) || { n: 0, ev: 0, last: "" };
      s.n++;
      s.ev += (a.evidence || []).length;
      const end = a.endDate || a.startDate;
      if (end > s.last) s.last = end;
      m.set(a.categoryId, s);
    }
    return m;
  }, [activities]);
  const today = todayISO();
  const newCat = (groupId: string) => actions.editCat({ id: null, name: "", color: PALETTE[categories.length % PALETTE.length], groupId });
  const newGroup = () => actions.editGroup({ id: null, name: "", startDate: "", endDate: "" });
  const sections: { key: string; group: Group | null; cats: Category[] }[] = groups
    .slice()
    .sort(byStart)
    .map((g) => ({ key: g.id, group: g, cats: categories.filter((c) => c.groupId === g.id) }));
  const loose = categories.filter((c) => !groupById(groups, c.groupId));
  if (loose.length) sections.push({ key: "none", group: null, cats: loose });
  const defaultGroup = groups.find((g) => g.startDate <= today && today <= g.endDate)?.id || groups[0]?.id || "";

  return (
    <div className="mx-auto w-full max-w-[920px]">
      <PageHeader title="Rencana Kinerja" note={`${categories.length} rencana kinerja dalam ${groups.length} periode`}>
        <Button icon={<CalendarRange aria-hidden className="h-4 w-4 text-text-3" />} onClick={newGroup}>Periode baru</Button>
        <Button variant="primary" icon={<Plus aria-hidden className="h-4 w-4" />} onClick={() => newCat(defaultGroup)}>Rencana kinerja</Button>
      </PageHeader>

      {!sections.length && (
        <Card>
          <EmptyState icon={<Target />} title="Belum ada periode" body="Buat periode dulu, misalnya Semester I. Rencana kinerja di dalamnya bisa dipilih untuk kegiatan yang tanggalnya masuk periode itu.">
            <Button variant="primary" onClick={newGroup}>Buat periode</Button>
          </EmptyState>
        </Card>
      )}

      <div className="space-y-6">
        {sections.map(({ key, group: g, cats }) => {
          const total = cats.reduce((sum, c) => sum + (stats.get(c.id)?.n || 0), 0);
          return (
            <section key={key} aria-label={g?.name || "Tanpa periode"}>
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
                <h2 className="m-0 text-md font-semibold text-text">{g ? g.name || "Periode tanpa nama" : "Tanpa periode"}</h2>
                {g && <span className="text-sm text-text-3">{rangeLabel(g.startDate, g.endDate)}</span>}
                {g && g.startDate <= today && today <= g.endDate && <Badge tone="accent">Berjalan</Badge>}
                <span className="flex-1" />
                <span className="text-sm tabular-nums text-text-3">{total} kegiatan</span>
                {g && (
                  <DropdownMenu width={190} trigger={<IconButton size="sm" label={`Aksi periode ${g.name}`} title="Aksi periode"><Ellipsis className="h-4 w-4" /></IconButton>}>
                    <MenuItem icon={<Plus />} onSelect={() => newCat(g.id)}>Tambah rencana kinerja</MenuItem>
                    <MenuItem icon={<Pencil />} onSelect={() => actions.editGroup({ ...g })}>Ubah periode</MenuItem>
                    <MenuSeparator />
                    <MenuItem icon={<Trash2 />} danger onSelect={() => actions.deleteGroup(g.id)}>Hapus periode</MenuItem>
                  </DropdownMenu>
                )}
              </div>
              {!g && <p className="m-0 mb-2 px-1 text-sm text-warn">Tidak bisa dipilih saat mencatat kegiatan sampai diberi periode.</p>}
              <Card>
                {!cats.length ? (
                  <div className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm text-text-3">
                    <span className="flex-1">Belum ada rencana kinerja di periode ini.</span>
                    <Button size="sm" onClick={() => newCat(g!.id)}>Tambah</Button>
                  </div>
                ) : (
                  <ul className="m-0 list-none p-0">
                    {cats.map((c) => {
                      const s = stats.get(c.id);
                      return (
                        <li key={c.id} className="flex items-center border-b border-sep pr-2 last:border-0 hover:bg-fill">
                          <button type="button" onClick={() => actions.showJournal({ cat: c.id })} title="Lihat kegiatannya di jurnal" className="jkk-noscale flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-3 pl-5 pr-3 text-left">
                            <Dot color={c.color} className="mt-[5px] h-2.5 w-2.5" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-text [overflow-wrap:anywhere]">{c.name || "Tanpa nama"}</span>
                              <span className="mt-0.5 block text-xs text-text-3">{s ? `${s.n} kegiatan, ${s.ev} bukti dukung, terakhir ${fmtMed(s.last)}` : "Belum ada kegiatan"}</span>
                            </span>
                            <ChevronRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-text-3" />
                          </button>
                          <DropdownMenu width={150} trigger={<IconButton size="sm" label={`Aksi untuk ${c.name}`} title="Aksi"><Ellipsis className="h-4 w-4" /></IconButton>}>
                            <MenuItem icon={<Pencil />} onSelect={() => actions.editCat({ id: c.id, name: c.name, color: c.color, groupId: groupById(groups, c.groupId) ? c.groupId! : "" })}>Ubah</MenuItem>
                            <MenuItem icon={<Trash2 />} danger onSelect={() => actions.deleteCat(c.id)}>Hapus</MenuItem>
                          </DropdownMenu>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </section>
          );
        })}
      </div>
    </div>
  );
}
export const PlansPage = memo(Plans);

export function CatDialog({ draft: d, groups, error, isMobile, onChange, onSave, onClose }: {
  draft: CatDraft; groups: Group[]; error: string | null; isMobile: boolean; onChange: (p: Partial<CatDraft>) => void; onSave: () => void; onClose: () => void;
}) {
  // Keep a colour chosen outside today's palette (imports, older data) pickable.
  const colors = PALETTE.some((c) => c.toLowerCase() === d.color.toLowerCase()) ? PALETTE : [d.color, ...PALETTE];
  const title = d.id ? "Ubah rencana kinerja" : "Rencana kinerja baru";
  return (
    <ModalFrame isMobile={isMobile} label={title} width={480} zIndex={65} onRequestClose={onClose}>
      <ModalHeader title={title} onClose={onClose} />
      <form noValidate onSubmit={(e) => { e.preventDefault(); onSave(); }} className="flex min-h-0 flex-col">
        <ModalBody className="space-y-5">
          <Field id="rk-name" label="Nama" required error={error || undefined}>
            <textarea id="rk-name" data-autofocus rows={3} value={d.name} aria-invalid={!!error} aria-describedby={error ? "rk-name-msg" : undefined}
              onChange={(e) => onChange({ name: e.target.value.replace(/\n/g, " ") })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onSave(); } }}
              placeholder="Rumusan rencana kinerja" className={cx(fieldCls, "px-3 py-2")} />
          </Field>
          <Field id="rk-group" label="Periode" hint={d.groupId ? undefined : "Tanpa periode, rencana kinerja ini tidak bisa dipilih saat mencatat kegiatan."}>
            <select id="rk-group" value={d.groupId} onChange={(e) => onChange({ groupId: e.target.value })} className={cx(inputCls, "cursor-pointer")}>
              <option value="">Tanpa periode</option>
              {groups.slice().sort(byStart).map((g) => <option key={g.id} value={g.id}>{g.name} ({rangeLabel(g.startDate, g.endDate)})</option>)}
            </select>
          </Field>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-1.5 p-0 text-sm font-medium text-text">Warna</legend>
            <div className="flex flex-wrap gap-2">
              {colors.map((c, i) => {
                const on = c.toLowerCase() === d.color.toLowerCase();
                return (
                  <label key={c} className={cx("relative h-8 w-8 cursor-pointer rounded-control ring-offset-2 ring-offset-surface focus-within:ring-2 focus-within:ring-accent-text max-md:h-10 max-md:w-10", on && "ring-2 ring-text")} style={{ background: c }}>
                    <input type="radio" name="rk-color" checked={on} onChange={() => onChange({ color: c })} aria-label={`Warna ${i + 1}`} className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0" />
                  </label>
                );
              })}
            </div>
          </fieldset>
        </ModalBody>
        <ModalFooter>
          <span className="flex-1" />
          <Button onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary">Simpan</Button>
        </ModalFooter>
      </form>
    </ModalFrame>
  );
}

export function GroupDialog({ draft: d, error, isMobile, onChange, onSave, onClose }: {
  draft: GroupDraft; error: string | null; isMobile: boolean; onChange: (p: Partial<GroupDraft>) => void; onSave: () => void; onClose: () => void;
}) {
  const title = d.id ? "Ubah periode" : "Periode baru";
  return (
    <ModalFrame isMobile={isMobile} label={title} width={440} zIndex={65} onRequestClose={onClose}>
      <ModalHeader title={title} onClose={onClose} />
      <form noValidate onSubmit={(e) => { e.preventDefault(); onSave(); }} className="flex min-h-0 flex-col">
        <ModalBody className="space-y-5">
          <Field id="pr-name" label="Nama periode" required>
            <input id="pr-name" data-autofocus value={d.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="Misalnya Semester I 2026" autoComplete="off" className={inputCls} />
          </Field>
          <Field id="pr-from" label="Rentang tanggal" required hint={error ? undefined : "Rentang antarperiode tidak boleh tumpang tindih."}>
            <div className="flex items-center gap-2">
              <input id="pr-from" type="date" value={d.startDate} onChange={(e) => onChange({ startDate: e.target.value })} className={inputCls} />
              <span className="text-sm text-text-3">sampai</span>
              <input aria-label="Tanggal selesai" type="date" value={d.endDate} onChange={(e) => onChange({ endDate: e.target.value })} className={inputCls} />
            </div>
          </Field>
          {error && <p role="alert" className="jkk-in m-0 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        </ModalBody>
        <ModalFooter>
          <span className="flex-1" />
          <Button onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary">Simpan</Button>
        </ModalFooter>
      </form>
    </ModalFrame>
  );
}
