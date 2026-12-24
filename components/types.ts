import type { CalMode, JournalView } from "@/lib/prefs";
import type { RangeState } from "@/lib/analytics";
import type { Completeness, Sort } from "@/lib/filters";
import type { Section } from "@/lib/nav";
import type { Evidence, ShareLink } from "@/lib/types";

/** Editor form. Times/dates stay strings, exactly as they are stored. */
export type FormState = {
  categoryId: string;
  startDate: string;
  endDate: string;
  isRange: boolean;
  hasTime: boolean;
  startTime: string;
  endTime: string;
  title: string;
  capaian: string;
  uraian: string;
  jumlahCapaian: string;
  evidence: Evidence[];
  linkDraft: string;
  /** This form is a copy of an existing activity (its date starts out blank). */
  isDuplicate: boolean;
};
export type FormErrors = Partial<Record<"title" | "startDate" | "endDate" | "startTime" | "categoryId" | "jumlahCapaian" | "link", string>>;

export type CatDraft = { id: string | null; name: string; color: string; groupId: string };
export type GroupDraft = { id: string | null; name: string; startDate: string; endDate: string };

/** Which way the calendar last stepped (drives the slide-in side). */
export type NavDir = "next" | "prev" | "none";

export type JournalFilterPatch = { cat?: string; completeness?: Completeness; range?: RangeState | null };

/**
 * Everything a view can ask the app to do. One object for the app's lifetime, so
 * memoised views never re-render because a callback changed identity.
 */
export type Actions = {
  open: (id: string) => void;
  edit: (id: string) => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
  create: (prefill?: Partial<FormState>) => void;
  openDay: (iso: string) => void;
  openImages: (images: string[], index: number, title: string) => void;
  goto: (s: Section) => void;
  showJournal: (f: JournalFilterPatch) => void;
  setSearch: (v: string) => void;
  setFilter: (f: JournalFilterPatch) => void;
  clearFilters: () => void;
  setView: (v: JournalView) => void;
  setSort: (s: Sort) => void;
  setPage: (n: number) => void;
  setPageSize: (n: number) => void;
  setCalMode: (m: CalMode) => void;
  setCalDate: (iso: string) => void;
  stepDate: (delta: number) => void;
  setDashRange: (r: RangeState) => void;
  setReportRange: (r: RangeState) => void;
  exportExcel: () => void;
  exportCsv: (ids: string[]) => void;
  share: (range?: { from: string; to: string }) => void;
  print: (range: { from: string; to: string }) => void;
  editCat: (d: CatDraft) => void;
  deleteCat: (id: string) => void;
  editGroup: (d: GroupDraft) => void;
  deleteGroup: (id: string) => void;
  loadShares: () => void;
  copyUrl: (url: string) => void;
  revokeShare: (link: ShareLink, revoked: boolean) => void;
};
