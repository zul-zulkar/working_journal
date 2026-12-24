"use client";

import React, { memo } from "react";
import { Copy, ExternalLink, Link2, Plus, RotateCcw, Unlink } from "lucide-react";
import { fmtMed, rangeLabel, toISO } from "@/lib/format";
import { actsInRange } from "@/lib/report";
import { shareLinkUrl } from "@/lib/share-url";
import type { Activity, Category, Group, ShareLink } from "@/lib/types";
import type { Actions } from "../types";
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, Skeleton, cx } from "../ui/primitives";

/** Date of an ISO timestamp in this device's time zone. */
const stamp = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : fmtMed(toISO(d));
};

function SharesPage({ activities, categories, groups, actions, shares, busy, error }: {
  activities: Activity[]; categories: Category[]; groups: Group[]; actions: Actions; shares: ShareLink[] | null; busy: boolean; error: string | null;
}) {
  const active = (shares || []).filter((x) => !x.revokedAt);
  const revoked = (shares || []).filter((x) => !!x.revokedAt);
  const row = (l: ShareLink) => {
    const off = !!l.revokedAt;
    const n = actsInRange({ activities, categories, groups }, l).length;
    const url = shareLinkUrl(l.token);
    return (
      <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-sep py-3 pl-5 pr-3 last:border-0">
        <div className="min-w-0 flex-1 basis-64">
          <p className={cx("m-0 flex items-center gap-2 text-sm font-medium [overflow-wrap:anywhere]", off ? "text-text-2" : "text-text")}>{l.title}{off && <Badge>Dicabut</Badge>}</p>
          <p className="m-0 mt-0.5 text-xs text-text-3">{rangeLabel(l.from, l.to)}, {n} kegiatan, {off ? `dicabut ${stamp(l.revokedAt)}` : `dibuat ${stamp(l.createdAt)}`}</p>
        </div>
        {off ? (
          <Button size="sm" icon={<RotateCcw aria-hidden className="h-3.5 w-3.5 text-text-3" />} onClick={() => actions.revokeShare(l, false)}>Aktifkan lagi</Button>
        ) : (
          <div className="flex items-center gap-1.5">
            <Button size="sm" icon={<Copy aria-hidden className="h-3.5 w-3.5 text-text-3" />} onClick={() => actions.copyUrl(url)}>Salin</Button>
            <IconButton size="sm" label={`Buka tautan ${l.title}`} title="Buka di tab baru" onClick={() => window.open(url, "_blank", "noopener")}><ExternalLink className="h-4 w-4" /></IconButton>
            <Button size="sm" variant="danger-ghost" icon={<Unlink aria-hidden className="h-3.5 w-3.5" />} onClick={() => actions.revokeShare(l, true)}>Cabut</Button>
          </div>
        )}
      </li>
    );
  };
  return (
    <div className="mx-auto w-full max-w-[920px]">
      <PageHeader title="Tautan Bagikan" note={shares ? `${active.length} aktif${revoked.length ? `, ${revoked.length} dicabut` : ""}` : "Memuat"}>
        <Button variant="primary" icon={<Plus aria-hidden className="h-4 w-4" />} onClick={() => actions.share()}>Buat tautan</Button>
      </PageHeader>
      {error && (
        <div role="alert" className="jkk-in mb-4 flex items-center gap-3 rounded-control bg-danger-soft py-1.5 pl-3 pr-1.5 text-sm text-danger">
          <span className="flex-1">{error}</span>
          <Button size="sm" variant="ghost" className="!text-danger" onClick={actions.loadShares}>Coba lagi</Button>
        </div>
      )}
      {!shares && busy && (
        <Card>{[0, 1, 2].map((i) => <div key={i} className="border-b border-sep px-5 py-4 last:border-0"><Skeleton className="h-4 w-48" /><Skeleton className="mt-2 h-3 w-72 max-w-full" /></div>)}</Card>
      )}
      {shares && (
        <Card>
          {active.length ? (
            <ul className="m-0 list-none p-0">{active.map(row)}</ul>
          ) : (
            <EmptyState compact icon={<Link2 />} title="Belum ada tautan aktif" body="Tautan tercatat di sini begitu disalin atau dibuka." />
          )}
        </Card>
      )}
      {revoked.length > 0 && (
        <section className="mt-6">
          <h2 className="m-0 mb-2 px-1 text-md font-semibold text-text">Dicabut</h2>
          <Card><ul className="m-0 list-none p-0">{revoked.map(row)}</ul></Card>
        </section>
      )}
      <p className="m-0 mt-4 px-1 text-xs text-text-3">Tautan yang dibuat sebelum daftar ini tersedia tidak tercatat di sini dan tetap berlaku.</p>
    </div>
  );
}

export default memo(SharesPage);
