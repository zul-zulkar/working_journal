"use client";

import React, { useRef } from "react";
import type { ReactNode } from "react";
import { Download, FileSpreadsheet, LogOut, RefreshCw, Upload } from "lucide-react";
import type { CalMode, JournalView, Theme } from "@/lib/prefs";
import { Segmented } from "../Motion";
import type { SyncState } from "../shell/AppShell";
import type { Actions } from "../types";
import { Badge, Button, Card, PageHeader, cx, inputCls } from "../ui/primitives";

export default function SettingsPage(p: {
  theme: Theme;
  onToggleTheme: () => void;
  view: JournalView;
  pageSize: number;
  calMode: CalMode;
  actions: Actions;
  counts: { activities: number; categories: number; groups: number };
  sync: SyncState;
  onSyncNow: () => void;
  onTemplate: () => void;
  onImport: (f: File) => void;
  onLogout: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="mx-auto w-full max-w-[760px]">
      <PageHeader title="Pengaturan" />
      <Group title="Tampilan" note="Disimpan di perangkat ini saja.">
        <Row label="Tema">
          <Segmented label="Tema" value={p.theme} onChange={(v) => v !== p.theme && p.onToggleTheme()} options={[{ value: "light", label: "Terang" }, { value: "dark", label: "Gelap" }]} />
        </Row>
        <Row label="Tampilan jurnal">
          <Segmented label="Tampilan jurnal" value={p.view} onChange={p.actions.setView} options={[{ value: "table", label: "Tabel" }, { value: "list", label: "Daftar" }, { value: "grid", label: "Galeri" }]} />
        </Row>
        <Row label="Baris per halaman">
          <select aria-label="Baris per halaman" value={p.pageSize} onChange={(e) => p.actions.setPageSize(Number(e.target.value))} className={cx(inputCls, "!w-24 cursor-pointer")}>
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Row>
        <Row label="Tampilan kalender">
          <Segmented label="Tampilan kalender" value={p.calMode} onChange={p.actions.setCalMode} options={[{ value: "month", label: "Bulan" }, { value: "week", label: "Minggu" }, { value: "day", label: "Hari" }]} />
        </Row>
      </Group>

      <Group title="Data" note={`${p.counts.activities} kegiatan, ${p.counts.categories} rencana kinerja, ${p.counts.groups} periode`}>
        <Row label="Penyimpanan" note="Google Sheets. Perubahan tersimpan otomatis dan disamakan dengan perangkat lain.">
          <Badge tone={p.sync === "ok" ? "ok" : p.sync === "saving" ? "neutral" : "danger"}>{p.sync === "ok" ? "Tersimpan" : p.sync === "saving" ? "Menyimpan" : "Belum tersimpan"}</Badge>
          <Button icon={<RefreshCw aria-hidden className="h-4 w-4 text-text-3" />} onClick={p.onSyncNow}>{p.sync === "error" ? "Coba simpan" : "Periksa pembaruan"}</Button>
        </Row>
        <Row label="Ekspor Excel" note="Seluruh jurnal, bisa diimpor kembali.">
          <Button icon={<Download aria-hidden className="h-4 w-4 text-text-3" />} onClick={p.actions.exportExcel}>Unduh</Button>
        </Row>
        <Row label="Impor Excel" note="Baris dengan ID yang cocok diperbarui, baris baru ditambahkan. Tidak ada yang dihapus.">
          <Button variant="ghost" icon={<FileSpreadsheet aria-hidden className="h-4 w-4" />} onClick={p.onTemplate}>Template</Button>
          <Button icon={<Upload aria-hidden className="h-4 w-4 text-text-3" />} onClick={() => file.current?.click()}>Pilih berkas</Button>
          <input
            ref={file}
            type="file"
            accept=".xlsx"
            hidden
            aria-label="Berkas Excel untuk diimpor"
            onChange={(e) => {
              const f = e.target.files?.[0];
              // Cleared so the same file can be picked again after a failure.
              e.target.value = "";
              if (f) p.onImport(f);
            }}
          />
        </Row>
      </Group>

      <Group title="Akses" note="Aplikasi ini untuk satu pemilik dan dijaga satu kata sandi.">
        <Row label="Sesi di perangkat ini" note="Kata sandi diatur lewat konfigurasi server (APP_PASSWORD).">
          <Button variant="danger-ghost" icon={<LogOut aria-hidden className="h-4 w-4" />} onClick={p.onLogout}>Keluar</Button>
        </Row>
      </Group>
    </div>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mb-7">
      <h2 className="m-0 text-md font-semibold text-text">{title}</h2>
      {note && <p className="m-0 mt-0.5 text-sm text-text-3">{note}</p>}
      <Card className="mt-3 divide-y divide-sep">{children}</Card>
    </section>
  );
}

function Row({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
      <div className="min-w-0 flex-1 basis-52">
        <p className="m-0 text-sm font-medium text-text">{label}</p>
        {note && <p className="m-0 mt-0.5 text-sm text-text-3">{note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
