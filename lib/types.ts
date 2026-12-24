// Domain model — mirrors the data shape used by the Claude Design prototype.
// Activities + Categories live in Google Sheets; evidence images live in Vercel
// Blob (public CDN url) or, for legacy entries, Google Drive (fileId — the
// binary never sits in the sheet).

export type EvidenceImage = {
  id: string;
  type: "image";
  name: string;
  /** Public CDN URL (Vercel Blob) — set on new uploads. */
  url?: string;
  /** Legacy Google Drive file id, rendered via /api/image/[fileId]. */
  fileId?: string;
};

export type EvidenceLink = {
  id: string;
  type: "link";
  name: string;
  url: string;
  /** Set on a minutes-of-meeting document (PDF) attached through "Notulen". */
  notulen?: boolean;
};

export type Evidence = EvidenceImage | EvidenceLink;

export type Category = {
  id: string;
  name: string;
  color: string;
  /**
   * Group (periode) this Rencana Kinerja belongs to. A Rencana Kinerja is only
   * selectable for an activity whose date falls inside its group's date range.
   * Empty/undefined = ungrouped (hidden from the activity editor until assigned).
   */
  groupId?: string;
};

/**
 * A date-bounded grouping of Rencana Kinerja (mis. periode SKP: Semester I/II).
 * Group ranges must not overlap — each date maps to at most one group, so an
 * activity's date deterministically selects which Rencana Kinerja are available.
 */
export type Group = {
  id: string;
  name: string;
  /** ISO date yyyy-mm-dd */
  startDate: string;
  /** ISO date yyyy-mm-dd */
  endDate: string;
};

export type Activity = {
  id: string;
  categoryId: string;
  /** ISO date yyyy-mm-dd */
  startDate: string;
  /** ISO date yyyy-mm-dd (equals startDate for single-day activities) */
  endDate: string;
  /** HH:mm or "" */
  startTime: string;
  /** HH:mm or "" */
  endTime: string;
  title: string;
  capaian: string;
  evidence: Evidence[];
  /** Optional free-text detail; left out (not "") when empty. */
  uraian?: string;
  /** Optional quantity achieved, a number kept as typed; left out when empty. */
  jumlahCapaian?: string;
};

export type JournalData = {
  activities: Activity[];
  categories: Category[];
  groups: Group[];
};

/**
 * A share link the owner handed out (recorded when it is copied / opened from
 * the Bagikan panel). Kept apart from JournalData: it is not part of the synced
 * journal document, and a revoked row is what makes /share/[token] refuse the
 * link — so rows are revoked (revokedAt set), never deleted.
 */
export type ShareLink = {
  id: string;
  /** Signed token — the public URL is /share/<token>. */
  token: string;
  title: string;
  /** ISO date yyyy-mm-dd */
  from: string;
  /** ISO date yyyy-mm-dd */
  to: string;
  /** ISO timestamp */
  createdAt: string;
  /** ISO timestamp, or "" while the link is active. */
  revokedAt: string;
};
