"use client";

import React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { LazyMotion, MotionConfig, domMax } from "motion/react";
import * as m from "motion/react-m";
import { addDays, currentGroup, presetRange } from "@/lib/analytics";
import type { RangeState } from "@/lib/analytics";
import { clearDraft, draftHasContent, readDraft, writeDraft } from "@/lib/draft";
import { NO_FILTERS, catMap, passes, toCsv } from "@/lib/filters";
import type { Completeness, Filters, Sort } from "@/lib/filters";
import { imageUrl, isNotulen, parseD, rangeLabel, toISO, todayISO, uid, validateGroupRange } from "@/lib/format";
import { compressImage } from "@/lib/image";
import { mergeJournal, sameData } from "@/lib/merge";
import { SECTIONS, sectionFromPath } from "@/lib/nav";
import type { Section } from "@/lib/nav";
import { applyRail, applyTheme, readPrefs, writePrefs } from "@/lib/prefs";
import type { CalMode, JournalView, Theme } from "@/lib/prefs";
import { buildReport } from "@/lib/report";
import type { ShareConfig } from "@/lib/report";
import { shareLinkUrl } from "@/lib/share-url";
import type { Activity, Category, Evidence, EvidenceImage, Group, JournalData, ShareLink } from "@/lib/types";
import type { Actions, CatDraft, FormErrors, FormState, GroupDraft, JournalFilterPatch, NavDir } from "./types";
import CalendarView, { DayPanel } from "./calendar/CalendarView";
import ActivityDetail from "./journal/ActivityDetail";
import ActivityEditor from "./journal/ActivityEditor";
import JournalPage from "./journal/JournalPage";
import Lightbox from "./Lightbox";
import type { LightboxState } from "./Lightbox";
import { CatDialog, GroupDialog, PlansPage } from "./manage/PlansPage";
import SettingsPage from "./manage/SettingsPage";
import SharePanel from "./manage/SharePanel";
import SharesPage from "./manage/SharesPage";
import { Presence, prefersReducedMotion, runThemeTransition } from "./Motion";
import AppShell from "./shell/AppShell";
import { LoadError, SectionSkeleton } from "./shell/States";
import { ConfirmDialog, Toast } from "./ui/feedback";
import type { ConfirmOptions, ToastState } from "./ui/feedback";

// Charts and the print layout are the only heavy parts — loaded on first use.
const loading = (section: Section) => function Loading() { return <SectionSkeleton section={section} />; };
const Dashboard = dynamic(() => import("./dashboard/Dashboard"), { ssr: false, loading: loading("dashboard") });
const ReportsPage = dynamic(() => import("./reports/ReportsPage"), { ssr: false, loading: loading("reports") });
const ReportView = dynamic(() => import("./ReportView"), { ssr: false });

const MOBILE_MAX = 860;
// Keystroke -> re-filter delay. Long enough that the "sedang mencari" state is
// actually visible, short enough that results never feel late.
const SEARCH_DEBOUNCE = 280;
// Multi-device sync: how often a visible tab checks for changes made elsewhere
// (it also checks the moment the tab regains focus).
const POLL_MS = 15000;
const DRAFT_SAVE_DELAY = 400;

const OWNER_SECTIONS: Section[] = ["dashboard", "journal", "calendar", "reports", "plans", "links", "settings"];
// A shared link always opens on the calendar of the shared range.
const SHARED_SECTIONS: Section[] = ["calendar", "journal"];

type State = {
  loaded: boolean;
  error: string | null;
  theme: Theme;
  width: number;
  activities: Activity[];
  categories: Category[];
  groups: Group[];
  /** Public view only — the owner's section comes from the URL. */
  sharedSection: Section;
  railCollapsed: boolean;
  drawerOpen: boolean;

  // Jurnal
  view: JournalView;
  sort: Sort;
  page: number;
  pageSize: number;
  search: string;
  /** Debounced, normalised copy of `search` — what every view filters on. */
  searchApplied: string;
  /** A keystroke is still waiting for the debounce (drives the busy state). */
  searching: boolean;
  filterCat: string;
  completeness: Completeness;
  filterRange: RangeState | null;

  // Kalender: one anchor date; month / week / day are windows around it.
  calMode: CalMode;
  calDate: string;
  navDir: NavDir;
  dayView: string | null;

  dashRange: RangeState | null;
  reportRange: RangeState | null;

  editorOpen: boolean;
  editingId: string | null;
  form: FormState | null;
  formErrors: FormErrors;
  /** "resumed": the form was filled from the draft; "available": one exists. */
  draftNote: "resumed" | "available" | null;
  /** Images still uploading for the open form. */
  uploads: number;
  detailId: string | null;
  /** Just saved — briefly highlighted wherever it is listed. */
  recentId: string | null;

  catDialog: CatDraft | null;
  groupDialog: GroupDraft | null;
  dialogError: string | null;

  /** Recorded share links (GET /api/shares); null until first loaded. */
  shares: ShareLink[] | null;
  sharesBusy: boolean;
  sharesError: string | null;
  shareOpen: boolean;
  shareCfg: ShareConfig | null;
  /** Signed token for the current shareCfg, minted server-side (see /api/share). */
  shareToken: string | null;
  shareTokenBusy: boolean;
  /** Why the last /api/share call failed — kept on screen in the panel, not just a toast. */
  shareError: string | null;
  /** Printable report on screen instead of the app. */
  printCfg: ShareConfig | null;

  lightbox: LightboxState | null;
  confirm: ConfirmOptions | null;
  toast: ToastState | null;
  /** Bumped per flash() so a repeated message still replays its entrance. */
  toastSeq: number;
  /** Save state shown in the top bar. */
  sync: "ok" | "saving" | "error";
};

/**
 * Public, read-only copy of the journal (/share/[token] and /demo): the same UI
 * as the owner's Jurnal and Kalender, minus everything that edits, saves or
 * calls the owner-only /api routes. `data` is already cut down to [from, to] on
 * the server, so activities outside the shared range never reach the browser.
 */
export type SharedJournal = {
  title: string;
  from: string;
  to: string;
  data: JournalData;
  /** /demo: sample data, with an explanatory banner. */
  demo?: boolean;
};

export default function JurnalApp({ shared }: { shared?: SharedJournal }) {
  const pathname = usePathname();
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <JurnalCore shared={shared} section={sectionFromPath(pathname)} />
      </MotionConfig>
    </LazyMotion>
  );
}

type Props = { shared?: SharedJournal; section: Section };

/**
 * State, persistence and actions. Rendering lives in the section components;
 * they get slices of state plus the stable `actions` object below.
 */
class JurnalCore extends React.Component<Props, State> {
  private mounted = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private shareTokenTimer: ReturnType<typeof setTimeout> | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private draftTimer: ReturnType<typeof setTimeout> | null = null;
  private recentTimer: ReturnType<typeof setTimeout> | null = null;
  private shareTokenSeq = 0;
  /** Identifies the open form, so a late upload can't land in another one. */
  private formSeq = 0;
  private answerConfirm: ((ok: boolean) => void) | null = null;
  /** Tokens with a POST /api/shares in flight (a double click records once). */
  private recordingShares = new Set<string>();
  private onResize = () => {
    if (this.mounted) this.setState({ width: window.innerWidth });
  };
  // ---- multi-device sync ----
  // `base`/`serverRev` describe the server copy our state was last reconciled
  // with. Local edits mark the doc dirty and are saved (debounced, one request
  // in flight at a time) with baseRev; a 409 means another device saved first,
  // so we three-way merge (lib/merge.ts) and retry. Polls only apply when there
  // is nothing unsaved locally, and are discarded if an edit landed meanwhile.
  private base: JournalData | null = null;
  private serverRev: string | null = null;
  private dirty = false;
  private saving = false;
  private polling = false;
  private syncEpoch = 0;
  private conflictStreak = 0;
  private failStreak = 0;
  private lastPollAt = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private authLost = false;
  private onVisible = () => {
    if (document.visibilityState === "hidden") {
      // Leaving (app switch, tab close): push pending edits out right away.
      this.flushSave(true);
    } else if (Date.now() - this.lastPollAt > 2000) {
      this.poll();
    }
  };
  private onFocus = () => {
    if (Date.now() - this.lastPollAt > 2000) this.poll();
  };
  private onOnline = () => {
    if (this.dirty) this.flushSave();
    else this.poll();
  };
  private onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (!this.dirty && !this.saving) return;
    this.flushSave(true);
    e.preventDefault();
    e.returnValue = "";
  };
  private onDocPaste = (e: ClipboardEvent) => {
    if (this.state.editorOpen) this.pasteImages(e);
  };
  // Keyboard: ← / → step the calendar, N adds, / searches — unless typing in a
  // field or something sits on top (editor, lightbox, menus).
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest?.("[role=menu],[role=dialog],[role=tablist]"))) return;
    const st = this.state;
    if (!st.loaded || st.error || st.printCfg) return;
    const arrow = e.key === "ArrowLeft" || e.key === "ArrowRight";
    if (arrow) {
      // The day panel is the one overlay the arrows keep working in.
      if (this.overlayOpen({ ...st, dayView: null })) return;
      if (this.stepDate(e.key === "ArrowRight" ? 1 : -1)) e.preventDefault();
      return;
    }
    if (this.overlayOpen(st)) return;
    if (e.key.toLowerCase() === "n" && !this.props.shared) {
      e.preventDefault();
      this.openNew();
    } else if (e.key === "/") {
      e.preventDefault();
      const focus = () => document.getElementById("cari-kegiatan")?.focus();
      if (this.section() === "journal") focus();
      else {
        this.navigate("journal");
        setTimeout(focus, 120);
      }
    }
  };
  // ---- back-gesture / history trap (mobile Safari) ----
  // We keep one history entry on the stack while any overlay is open, so the
  // iOS edge-swipe back (or Android hardware back) closes the top overlay
  // instead of leaving the page — no need to reach the ✕ / back button up top.
  private histOpen = false;
  private poppingBack = false;
  private ignoreNextPop = false;
  /** navigate() turned the trap entry into the new page's entry: keep it. */
  private keepTrapEntry = false;
  private overlayOpen(st: State = this.state) {
    return !!(
      st.confirm ||
      st.catDialog ||
      st.groupDialog ||
      st.editorOpen ||
      st.dayView ||
      st.shareOpen ||
      st.detailId ||
      st.drawerOpen ||
      st.lightbox
    );
  }
  private armTrap() {
    try {
      window.history.pushState({ jkkOverlay: true }, "");
    } catch {
      /* ignore */
    }
    this.histOpen = true;
  }
  private onPopState = () => {
    // Our own history.back() cleanup — ignore, the entry is already gone.
    if (this.ignoreNextPop) {
      this.ignoreNextPop = false;
      return;
    }
    const st = this.state;
    if (!this.overlayOpen(st)) return;
    // Close the top overlay only (stacking order), without touching history.
    if (st.confirm) this.settleConfirm(false);
    else if (!st.lightbox && !st.catDialog && !st.groupDialog && st.editorOpen) {
      // Same guard as ✕: an edited record asks first, a new one keeps a draft.
      if (!this.requestCloseEditor(true)) {
        this.armTrap();
        return;
      }
    }
    const patch: Partial<State> = st.confirm
      ? { confirm: null }
      : st.lightbox
      ? { lightbox: null }
      : st.catDialog || st.groupDialog
      ? { catDialog: null, groupDialog: null }
      : st.editorOpen
      ? { editorOpen: false, editingId: null, form: null }
      : st.shareOpen
      ? { shareOpen: false }
      : st.detailId
      ? { detailId: null }
      : st.dayView
      ? { dayView: null }
      : { drawerOpen: false };
    this.poppingBack = true;
    this.setState(patch as State, () => {
      this.poppingBack = false;
      // Deeper overlays remain — re-arm the trap for the next back.
      if (this.overlayOpen()) this.armTrap();
      else this.histOpen = false;
    });
  };

  constructor(props: Props) {
    super(props);
    const shared = props.shared;
    this.state = {
      // Even with the data in hand, the public view waits for mount: width,
      // theme and "today" differ between the server render and the browser.
      loaded: false,
      error: null,
      theme: "light",
      width: 1200,
      activities: shared ? shared.data.activities : [],
      categories: shared ? shared.data.categories : [],
      groups: shared ? shared.data.groups : [],
      sharedSection: "calendar",
      railCollapsed: false,
      drawerOpen: false,
      view: "table",
      sort: "date-desc",
      page: 1,
      pageSize: 25,
      search: "",
      searchApplied: "",
      searching: false,
      filterCat: "all",
      completeness: "all",
      filterRange: null,
      calMode: "month",
      // The public view opens on the shared range (its latest activity), not on
      // today — which may well lie outside it.
      calDate: shared ? sharedAnchor(shared) : todayISO(),
      navDir: "none",
      dayView: null,
      dashRange: null,
      reportRange: null,
      editorOpen: false,
      editingId: null,
      form: null,
      formErrors: {},
      draftNote: null,
      uploads: 0,
      detailId: null,
      recentId: null,
      catDialog: null,
      groupDialog: null,
      dialogError: null,
      shares: null,
      sharesBusy: false,
      sharesError: null,
      shareOpen: false,
      shareCfg: null,
      shareToken: null,
      shareTokenBusy: false,
      shareError: null,
      printCfg: null,
      lightbox: null,
      confirm: null,
      toast: null,
      toastSeq: 0,
      sync: "ok",
    };
  }

  componentDidMount() {
    this.mounted = true;
    const prefs = readPrefs();
    const width = window.innerWidth;
    const theme = prefs.theme || "light";
    applyTheme(theme);
    window.addEventListener("resize", this.onResize);
    window.addEventListener("popstate", this.onPopState);
    window.addEventListener("keydown", this.onKeyDown);
    this.setState({
      width,
      theme,
      calDate: this.props.shared ? this.state.calDate : todayISO(),
      // Of the saved preferences the public view only takes the theme.
      ...(this.props.shared
        ? { loaded: true, view: width < MOBILE_MAX ? "list" : "table" }
        : {
            view: prefs.view || (width < MOBILE_MAX ? "list" : "table"),
            calMode: prefs.calMode || "month",
            sort: (prefs.sort as Sort) || "date-desc",
            pageSize: prefs.pageSize || 25,
            railCollapsed: !!prefs.railCollapsed,
          }),
    } as State);
    // Data came with the page — no load, sync, polling or paste-to-upload.
    if (this.props.shared) return;
    document.addEventListener("paste", this.onDocPaste);
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("focus", this.onFocus);
    window.addEventListener("online", this.onOnline);
    window.addEventListener("beforeunload", this.onBeforeUnload);
    this.load();
  }
  componentDidUpdate(prevProps: Props, prevState: State) {
    if (prevProps.section !== this.props.section) {
      const { label } = SECTIONS[this.props.section];
      document.title = label === "Jurnal Kegiatan" ? label : `${label} — Jurnal Kegiatan`;
      window.scrollTo(0, 0);
      if (this.props.section === "links" && this.state.loaded) this.loadShares();
    } else if (!prevState.loaded && this.state.loaded && !this.state.error && this.section() === "links") {
      this.loadShares();
    }
    const was = this.overlayOpen(prevState);
    const now = this.overlayOpen(this.state);
    if (was === now) return;
    // Page behind stays put while something is on top of it.
    document.documentElement.style.overflow = now ? "hidden" : "";
    if (now) {
      // First overlay opened — push a trap entry so back closes it.
      this.armTrap();
    } else {
      // Last overlay closed.
      this.histOpen = false;
      if (this.keepTrapEntry) {
        this.keepTrapEntry = false;
      } else if (!this.poppingBack) {
        // Closed via an in-app control (not the back gesture): drop the trap entry.
        this.ignoreNextPop = true;
        try {
          window.history.back();
        } catch {
          /* ignore */
        }
      }
    }
  }
  componentWillUnmount() {
    this.mounted = false;
    document.documentElement.style.overflow = "";
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("paste", this.onDocPaste);
    window.removeEventListener("popstate", this.onPopState);
    window.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("visibilitychange", this.onVisible);
    window.removeEventListener("focus", this.onFocus);
    window.removeEventListener("online", this.onOnline);
    window.removeEventListener("beforeunload", this.onBeforeUnload);
    for (const t of [this.shareTokenTimer, this.searchTimer, this.draftTimer, this.recentTimer, this.toastTimer, this.saveTimer, this.retryTimer, this.pollTimer]) {
      if (t) clearTimeout(t);
    }
  }

  // ---------- navigation ----------
  section(): Section {
    return this.props.shared ? this.state.sharedSection : this.props.section;
  }
  /** Switch section, closing whatever overlay is open. No server round trip. */
  navigate(s: Section, patch: Partial<State> = {}) {
    const next = {
      drawerOpen: false, dayView: null, detailId: null, shareOpen: false, lightbox: null,
      editorOpen: false, editingId: null, form: null, navDir: "none" as NavDir, ...patch,
    };
    if (this.props.shared) {
      this.setState({ ...next, sharedSection: s } as State, () => window.scrollTo(0, 0));
      return;
    }
    const path = SECTIONS[s].path;
    if (path !== window.location.pathname) {
      if (this.histOpen) {
        // The overlay's trap entry becomes this page's entry (going back from
        // here then returns to the page the overlay was opened on).
        this.keepTrapEntry = true;
        window.history.replaceState(null, "", path);
      } else window.history.pushState(null, "", path);
    }
    this.setState(next as State);
  }

  // ---------- persistence ----------
  async load() {
    try {
      const res = await fetch("/api/data", { cache: "no-store" });
      if (res.status === 401) return this.sessionExpired(true);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Gagal memuat data dari server.");
      }
      const raw = await res.json();
      const data = toJournal(raw);
      this.base = data;
      this.serverRev = typeof raw.rev === "string" ? raw.rev : null;
      this.setState({ loaded: true, error: null, ...data });
      this.schedulePoll();
    } catch (err) {
      const msg = err instanceof TypeError ? "Tidak dapat menghubungi server. Periksa koneksi internet." : (err as Error).message;
      this.setState({ loaded: true, error: msg || "Gagal memuat data." });
    }
  }
  /** The domain data as it stands in state (what gets saved). */
  domain(): JournalData {
    const { activities, categories, groups } = this.state;
    return { activities, categories, groups };
  }
  /**
   * setState for domain data, then persist to the server. Discrete actions save
   * at once; `debounce` (ms) is for edit-as-you-type fields such as renames.
   */
  commitData(patch: Partial<State>, cb?: () => void, opts?: { debounce?: number }) {
    this.setState(patch as State, () => {
      this.queueSave(opts?.debounce || 0);
      if (cb) cb();
    });
  }
  queueSave(delay = 0) {
    if (this.props.shared) return;
    this.dirty = true;
    this.syncEpoch++;
    if (this.state.sync !== "saving") this.setState({ sync: "saving" });
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushSave();
    }, delay);
  }
  /** Send the current state (one PUT at a time; edits made meanwhile follow). */
  async flushSave(leaving = false) {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.saving || !this.dirty || this.authLost) return;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.saving = true;
    this.dirty = false;
    const sent = this.domain();
    const body = JSON.stringify({ ...sent, baseRev: this.serverRev });
    let outcome: "ok" | "conflict" | "fail" | "auth" = "fail";
    let failMsg = "Gagal menyimpan ke server";
    try {
      const res = await fetch("/api/data", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body,
        // Lets the request outlive a closing tab (browsers cap keepalive bodies).
        keepalive: leaving && body.length < 60000,
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 401) {
        outcome = "auth";
      } else if (res.status === 409 && j.data) {
        // Another device saved first: fold our edits onto theirs, then retry.
        this.mergeRemote(toJournal(j.data), j.rev);
        outcome = "conflict";
      } else if (!res.ok) {
        failMsg = j.error || failMsg;
      } else {
        this.base = sent;
        this.serverRev = typeof j.rev === "string" ? j.rev : this.serverRev;
        outcome = "ok";
      }
    } catch {
      failMsg = "Tidak tersambung — perubahan disimpan saat koneksi kembali";
    } finally {
      this.saving = false;
      this.syncEpoch++;
    }
    if (!this.mounted) return;

    if (outcome === "ok") {
      this.failStreak = 0;
      this.conflictStreak = 0;
      if (this.dirty) this.flushSave();
      else this.setState({ sync: "ok" });
    } else if (outcome === "conflict") {
      this.failStreak = 0;
      if (++this.conflictStreak > 4) {
        this.dirty = true;
        this.setState({ sync: "error" });
        this.flash("Gagal menggabungkan perubahan — coba lagi", { tone: "error" });
        return;
      }
      // Runs after mergeRemote's state update has committed (queued behind it).
      this.setState({}, () => {
        if (this.dirty) this.flushSave();
        else this.setState({ sync: "ok" });
      });
    } else if (outcome === "auth") {
      this.dirty = true;
      this.sessionExpired();
    } else {
      this.dirty = true;
      this.failStreak++;
      this.setState({ sync: "error" });
      if (this.failStreak === 1) this.flash(failMsg, { tone: "error" });
      const wait = Math.min(30000, 2000 * 2 ** (this.failStreak - 1));
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.flushSave();
      }, wait);
    }
  }
  /** Rebase local state onto `remote` (three-way, against our last base). */
  mergeRemote(remote: JournalData, rev: string) {
    const local = this.domain();
    const merged = mergeJournal(this.base || remote, local, remote);
    this.base = remote;
    this.serverRev = rev;
    this.dirty = !sameData(merged, remote);
    this.setState(this.withValidFilter(merged) as State);
  }
  /** Adopt server data when nothing is pending locally. */
  applyRemote(remote: JournalData, rev: string | null, notify: boolean) {
    const changed = !sameData(remote, this.domain());
    this.base = remote;
    this.serverRev = rev;
    if (!changed) return;
    this.setState(this.withValidFilter(remote) as State);
    if (notify) this.flash("Diperbarui dari perangkat lain");
  }
  /** Drop a Rencana Kinerja filter whose category no longer exists. */
  withValidFilter(d: JournalData): Partial<State> & JournalData {
    const f = this.state.filterCat;
    const keep = f === "all" || f === "none" || d.categories.some((c) => c.id === f);
    return keep ? d : { ...d, filterCat: "all" };
  }
  schedulePoll() {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      this.poll().finally(() => {
        if (this.mounted) this.schedulePoll();
      });
    }, POLL_MS);
  }
  /** Pull changes saved from another device (cheap when nothing changed). */
  async poll() {
    if (!this.mounted || !this.state.loaded || this.state.error || this.authLost) return;
    if (document.visibilityState === "hidden") return;
    if (this.polling || this.saving || this.dirty) return;
    this.polling = true;
    this.lastPollAt = Date.now();
    const epoch = this.syncEpoch;
    try {
      const res = await fetch(`/api/data?since=${encodeURIComponent(this.serverRev || "")}`, {
        cache: "no-store",
      });
      if (res.status === 401) return this.sessionExpired();
      if (!res.ok) return;
      const j = await res.json();
      // An edit or save happened while we were asking — that state is newer.
      if (!this.mounted || epoch !== this.syncEpoch || this.saving || this.dirty) return;
      if (this.state.sync === "error" && !this.failStreak) this.setState({ sync: "ok" });
      if (j.unchanged) return;
      this.applyRemote(toJournal(j), typeof j.rev === "string" ? j.rev : null, true);
    } catch {
      /* offline — the next tick (or the "online" event) tries again */
    } finally {
      this.polling = false;
    }
  }
  /** Session cookie expired or revoked: send the owner back to the login page. */
  sessionExpired(immediate = false) {
    if (this.authLost) return;
    this.authLost = true;
    const go = () => window.location.replace("/login");
    if (immediate) return go();
    this.flash("Sesi berakhir — silakan masuk lagi");
    setTimeout(go, 1400);
  }
  /** fetch() for the app's own API that turns a 401 into the login redirect. */
  async api(input: string, init?: RequestInit): Promise<Response> {
    const res = await fetch(input, init);
    if (res.status === 401) {
      this.sessionExpired();
      throw new Error("Sesi berakhir — silakan masuk lagi");
    }
    return res;
  }
  async logout() {
    if (
      (this.dirty || this.saving) &&
      !(await this.confirm({
        title: "Keluar sebelum tersimpan?",
        body: "Ada perubahan yang belum sampai ke spreadsheet. Perubahan itu hilang bila Anda keluar sekarang.",
        action: "Tetap keluar",
        danger: true,
      }))
    )
      return;
    this.authLost = true;
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* the cookie is httpOnly — if this fails the session simply stays */
    }
    window.location.replace("/login");
  }

  // ---------- feedback ----------
  flash(msg: string, opts: { ms?: number; tone?: ToastState["tone"]; action?: ToastState["action"] } = {}) {
    this.setState((s) => ({ toast: { msg, tone: opts.tone || "info", action: opts.action }, toastSeq: s.toastSeq + 1 }));
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.dismissToast(), opts.ms || (opts.action ? 7000 : opts.tone === "error" ? 6000 : 2600));
  }
  dismissToast = () => {
    if (this.mounted) this.setState({ toast: null });
  };
  /** Ask before something irreversible. Resolves false on cancel / Escape / back. */
  confirm(o: ConfirmOptions): Promise<boolean> {
    this.settleConfirm(false);
    this.setState({ confirm: o });
    return new Promise((resolve) => (this.answerConfirm = resolve));
  }
  private settleConfirm(ok: boolean) {
    const answer = this.answerConfirm;
    this.answerConfirm = null;
    if (answer) answer(ok);
  }
  closeConfirm = (ok: boolean) => this.setState({ confirm: null }, () => this.settleConfirm(ok));

  // ---------- search ----------
  // Typing stays instant; the filtering behind it is debounced. Between the
  // keystroke and the debounce landing the app is visibly busy (spinner in the
  // box, scanning bar under the toolbar, results dimmed), so a search over a
  // large journal never looks like a frozen UI. Clearing applies immediately.
  setSearch(v: string) {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const q = v.trim().toLowerCase();
    if (!q) {
      this.setState({ search: v, searchApplied: "", searching: false, page: 1 });
      return;
    }
    this.setState({ search: v, searching: q !== this.state.searchApplied });
    this.searchTimer = setTimeout(() => {
      if (!this.mounted) return;
      this.setState({ searchApplied: q, searching: false, page: 1 });
    }, SEARCH_DEBOUNCE);
  }
  clearSearch() {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.setState({ search: "", searchApplied: "", searching: false });
  }
  /**
   * Nearest date to `fromISO` that still holds a match. The calendar shows one
   * period at a time, so a query whose hits sit elsewhere would otherwise look
   * like "tidak ada hasil" — this powers a jump instead of a dead end.
   */
  nearestMatch(fromISO: string): string | null {
    const filters = this.sharedFilters();
    const cats = catMap(this.state.categories);
    const from = parseD(fromISO).getTime();
    let best: string | null = null;
    let bestDist = Infinity;
    for (const a of this.state.activities) {
      if (!passes(a, filters, cats)) continue;
      const endISO = a.endDate || a.startDate;
      const s = parseD(a.startDate).getTime();
      const e = parseD(endISO).getTime();
      const dist = from < s ? s - from : from > e ? from - e : 0;
      if (dist < bestDist) {
        bestDist = dist;
        best = from < s ? a.startDate : from > e ? endISO : fromISO;
      }
    }
    return best;
  }
  /** Search box, Rencana Kinerja and completeness — not the journal's date range,
      which would only fight with the calendar's own period. */
  sharedFilters(): Filters {
    const { searchApplied, filterCat, completeness } = this.state;
    return { ...NO_FILTERS, q: searchApplied, cat: filterCat, completeness };
  }
  setFilter(f: JournalFilterPatch) {
    this.setState((s) => ({
      page: 1,
      filterCat: f.cat ?? s.filterCat,
      completeness: f.completeness ?? s.completeness,
      filterRange: f.range === undefined ? s.filterRange : f.range,
    }));
  }
  clearFilters() {
    this.clearSearch();
    this.setFilter({ cat: "all", completeness: "all", range: null });
  }

  // ---------- calendar ----------
  /** Prev / next for whichever date view is up: the open day panel, else the
      calendar's month / week / day. Shared by the pager and ← / →. */
  stepDate(delta: number): boolean {
    const st = this.state;
    if (st.dayView) {
      this.setState({ dayView: addDays(st.dayView, delta), navDir: delta > 0 ? "next" : "prev" });
      return true;
    }
    if (this.section() !== "calendar") return false;
    const d = parseD(st.calDate);
    let next = addDays(st.calDate, delta * (st.calMode === "week" ? 7 : 1));
    if (st.calMode === "month") {
      next = toISO(new Date(d.getFullYear(), d.getMonth() + delta, 1));
      // Back in the current month: anchor on today, so switching to Minggu /
      // Hari from there shows now rather than the 1st.
      if (next.slice(0, 7) === todayISO().slice(0, 7)) next = todayISO();
    }
    this.setState({ calDate: next, navDir: delta > 0 ? "next" : "prev" });
    return true;
  }
  setCalDate(iso: string) {
    if (!iso || iso === this.state.calDate) return;
    this.setState({ calDate: iso, navDir: iso > this.state.calDate ? "next" : "prev" });
  }

  // ---------- editor ----------
  blankForm(prefill?: Partial<FormState>): FormState {
    const d = prefill?.startDate || todayISO();
    // Start with no Rencana Kinerja selected — the user must pick one explicitly
    // (required on save) so it can't be mis-selected or skipped by accident.
    return {
      categoryId: "", isRange: false, hasTime: false, startTime: "", endTime: "", title: "",
      capaian: "", uraian: "", jumlahCapaian: "", evidence: [], linkDraft: "", isDuplicate: false, ...prefill, startDate: d, endDate: prefill?.endDate || d,
    };
  }
  private showForm(form: FormState, editingId: string | null, draftNote: State["draftNote"] = null) {
    this.formSeq++;
    // Closes a covering detail panel in the same update, so the history trap
    // never sees a moment without an overlay.
    // A draft written before these questions existed lacks them.
    form = { ...form, uraian: form.uraian || "", jumlahCapaian: form.jumlahCapaian || "" };
    this.setState({ editorOpen: true, editingId, form, draftNote, formErrors: {}, uploads: 0, detailId: null, drawerOpen: false });
  }
  /** A plain "add" picks an unfinished draft back up; one that starts from a
      date or a title opens as asked and only offers the draft. */
  openNew(prefill?: Partial<FormState>) {
    const draft = readDraft();
    if (draft && !prefill) this.showForm(draft, null, "resumed");
    else this.showForm(this.blankForm(prefill), null, draft ? "available" : null);
  }
  resumeDraft() {
    const draft = readDraft();
    if (draft) this.showForm(draft, null, "resumed");
  }
  discardDraft() {
    clearDraft();
    this.showForm(this.blankForm(), null);
  }
  formOf(a: Activity): FormState {
    return {
      categoryId: a.categoryId,
      startDate: a.startDate,
      endDate: a.endDate || a.startDate,
      isRange: !!(a.endDate && a.endDate !== a.startDate),
      hasTime: !!(a.startTime || a.endTime),
      startTime: a.startTime || "",
      endTime: a.endTime || "",
      title: a.title || "",
      capaian: a.capaian || "",
      uraian: a.uraian || "",
      jumlahCapaian: a.jumlahCapaian || "",
      evidence: (a.evidence || []).slice(),
      linkDraft: "",
      isDuplicate: false,
    };
  }
  byId(id: string | null): Activity | undefined {
    return this.state.activities.find((x) => x.id === id);
  }
  openEdit(id: string) {
    const a = this.byId(id);
    if (!a) return;
    if (this.props.shared) this.setState({ detailId: id });
    else this.showForm(this.formOf(a), id);
  }
  /**
   * New, unsaved copy of an activity. The date is left blank on purpose: a
   * duplicate almost always belongs to another day, and an empty required field
   * forces that choice instead of quietly reusing the source date. Evidence
   * carries over by reference (same Blob/Drive asset, fresh local ids) so
   * nothing is re-uploaded.
   */
  duplicate(source: FormState) {
    const evidence: Evidence[] = source.evidence.map((ev) => ({ ...ev, id: uid() }));
    this.showForm({ ...source, startDate: "", endDate: "", evidence, linkDraft: "", isDuplicate: true }, null);
  }
  closeEditor() {
    this.setState({ editorOpen: false, editingId: null, form: null, uploads: 0 });
  }
  /** Has the open form changed from what it started as? */
  isFormDirty(): boolean {
    const f = this.state.form;
    if (!f) return false;
    const a = this.byId(this.state.editingId);
    if (!a) return !this.state.editingId && draftHasContent(f);
    return (
      f.categoryId !== a.categoryId ||
      f.startDate !== a.startDate ||
      (f.isRange ? f.endDate : f.startDate) !== (a.endDate || a.startDate) ||
      (f.hasTime ? f.startTime : "") !== (a.startTime || "") ||
      (f.hasTime ? f.endTime : "") !== (a.endTime || "") ||
      f.title !== (a.title || "") ||
      f.capaian !== (a.capaian || "") ||
      f.uraian !== (a.uraian || "") ||
      f.jumlahCapaian !== (a.jumlahCapaian || "") ||
      !!f.linkDraft.trim() ||
      f.evidence.length !== (a.evidence || []).length ||
      f.evidence.some((ev, i) => ev.id !== (a.evidence || [])[i]?.id)
    );
  }
  /**
   * ✕, Batal, backdrop, drag-down, Escape and back all come through here. A new
   * activity is kept as a draft; an edited one asks first. Returns whether the
   * editor closed (the sheet springs back if not). `popped`: the back gesture is
   * closing it, so the caller updates state itself.
   */
  requestCloseEditor(popped = false): boolean {
    const f = this.state.form;
    if (f && this.isFormDirty()) {
      const keep = !this.state.editingId && writeDraft(f);
      if (!keep) {
        const saved = !!this.state.editingId;
        this.confirm({
          title: saved ? "Buang perubahan?" : "Buang isian ini?",
          body: saved ? "Perubahan pada kegiatan ini belum disimpan." : "Kegiatan ini belum disimpan.",
          action: "Buang",
          cancel: "Lanjut mengisi",
          danger: true,
        }).then((ok) => ok && this.closeEditor());
        return false;
      }
      this.flash("Draf disimpan di perangkat ini", { action: { label: "Buang draf", run: clearDraft } });
    }
    if (!popped) this.closeEditor();
    return true;
  }
  setForm(patch: Partial<FormState> | ((f: FormState) => Partial<FormState>)) {
    this.setState(
      (s) => {
        if (!s.form) return null;
        const delta = typeof patch === "function" ? patch(s.form) : patch;
        // Touching a field clears its message; changing dates re-checks both.
        const formErrors = { ...s.formErrors };
        for (const k of Object.keys(delta)) delete formErrors[k as keyof FormErrors];
        if ("startDate" in delta || "isRange" in delta) delete formErrors.endDate;
        if ("hasTime" in delta) delete formErrors.startTime;
        if ("linkDraft" in delta) delete formErrors.link;
        return { form: { ...s.form, ...delta }, formErrors };
      },
      () => {
        if (this.state.editingId) return;
        if (this.draftTimer) clearTimeout(this.draftTimer);
        this.draftTimer = setTimeout(() => {
          if (this.state.form && !this.state.editingId) writeDraft(this.state.form);
        }, DRAFT_SAVE_DELAY);
      },
    );
  }
  validateForm(f: FormState): FormErrors {
    const e: FormErrors = {};
    if (!f.title.trim()) e.title = "Isi nama kegiatan.";
    if (!f.startDate) e.startDate = "Isi tanggal kegiatan.";
    else if (f.isRange && !f.endDate) e.endDate = "Isi tanggal selesai.";
    else if (f.isRange && f.endDate < f.startDate) e.endDate = "Tanggal selesai mendahului tanggal mulai.";
    if (f.hasTime && f.endTime && !f.startTime) e.startTime = "Isi jam mulai.";
    if (!f.categoryId) e.categoryId = "Pilih rencana kinerja.";
    if (f.jumlahCapaian.trim() && !/^\d+([.,]\d+)?$/.test(f.jumlahCapaian.trim())) e.jumlahCapaian = "Isi dengan angka, misalnya 12 atau 2,5.";
    return e;
  }
  saveForm() {
    const { form: f, editorOpen, uploads, editingId } = this.state;
    // Second click of a double click: the form is already gone.
    if (!f || !editorOpen) return;
    if (uploads > 0) {
      this.flash("Tunggu sampai berkas selesai diunggah");
      return;
    }
    const formErrors = this.validateForm(f);
    // A pasted link that was never "added" would otherwise be lost silently.
    const pending = f.linkDraft.trim() ? parseLink(f.linkDraft) : null;
    if (f.linkDraft.trim() && !pending) formErrors.link = "Tautan tidak dikenali. Perbaiki atau kosongkan.";
    const first = (["title", "startDate", "endDate", "startTime", "categoryId", "jumlahCapaian", "link"] as const).find((k) => formErrors[k]);
    if (first) {
      this.setState({ formErrors }, () => {
        const el = document.getElementById(`f-${first}`);
        el?.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
        el?.focus({ preventScroll: true });
      });
      return;
    }
    const act: Activity = {
      id: editingId || uid(),
      categoryId: f.categoryId,
      startDate: f.startDate,
      endDate: f.isRange ? f.endDate : f.startDate,
      startTime: f.hasTime ? f.startTime : "",
      endTime: f.hasTime ? f.endTime : "",
      title: f.title.trim(),
      capaian: (f.capaian || "").trim(),
      evidence: pending ? [...f.evidence, pending] : f.evidence,
      ...(f.uraian.trim() ? { uraian: f.uraian.trim() } : {}),
      ...(f.jumlahCapaian.trim() ? { jumlahCapaian: f.jumlahCapaian.trim() } : {}),
    };
    const acts = this.state.activities.slice();
    const idx = acts.findIndex((a) => a.id === act.id);
    const editing = idx >= 0;
    if (editing) acts[idx] = act;
    else acts.unshift(act);
    if (this.draftTimer) clearTimeout(this.draftTimer);
    if (!editingId) clearDraft();
    this.commitData(
      { activities: acts, editorOpen: false, editingId: null, form: null, recentId: act.id, ...(editing ? {} : { page: 1 }) },
      () => this.flash(editing ? "Kegiatan diperbarui" : "Kegiatan dicatat", { tone: "success" }),
    );
    if (this.recentTimer) clearTimeout(this.recentTimer);
    this.recentTimer = setTimeout(() => this.mounted && this.setState({ recentId: null }), 2400);
  }
  async removeActivity(id: string) {
    const a = this.byId(id);
    if (!a) return;
    const ok = await this.confirm({ title: "Hapus kegiatan ini?", body: a.title, action: "Hapus", danger: true });
    if (!ok) return;
    const at = this.state.activities.findIndex((x) => x.id === id);
    if (at < 0) return;
    this.commitData(
      { activities: this.state.activities.filter((x) => x.id !== id), editorOpen: false, editingId: null, form: null, detailId: null },
      () => this.flash("Kegiatan dihapus", { tone: "success", action: { label: "Urungkan", run: () => this.restoreActivity(a, at) } }),
    );
  }
  restoreActivity(a: Activity, at: number) {
    if (this.byId(a.id)) return;
    const acts = this.state.activities.slice();
    acts.splice(Math.min(at, acts.length), 0, a);
    this.commitData({ activities: acts, recentId: a.id }, () => this.flash("Kegiatan dikembalikan", { tone: "success" }));
  }
  addLink() {
    const f = this.state.form;
    if (!f || !f.linkDraft.trim()) return;
    const link = parseLink(f.linkDraft);
    if (!link) {
      this.setState((s) => ({ formErrors: { ...s.formErrors, link: "Tautan tidak dikenali. Contoh: https://drive.google.com/…" } }));
      return;
    }
    this.setForm((ff) => ({ evidence: [...ff.evidence, link], linkDraft: "" }));
  }
  async uploadOne(blob: Blob, name: string) {
    const fd = new FormData();
    fd.append("file", blob, name);
    const res = await this.api("/api/upload", { method: "POST", body: fd });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Gagal mengunggah gambar.");
    return (j.files as { url?: string; fileId?: string; name: string }[]).map(
      (f): Evidence => ({ id: uid(), type: "image", name: f.name, url: f.url, fileId: f.fileId }),
    );
  }
  /**
   * One request per file: stays under Vercel's ~4.5 MB body cap, and one failure
   * doesn't cost the files already uploaded. Images only ever join the form they
   * were picked for.
   */
  async addImages(files: File[]) {
    if (!files.length) return;
    const seq = this.formSeq;
    const here = () => this.mounted && seq === this.formSeq && !!this.state.form;
    this.setState((s) => ({ uploads: s.uploads + files.length }));
    let failed = "";
    for (const file of files) {
      try {
        const blob = await compressImage(file);
        const imgs = await this.uploadOne(blob, file.name || "clipboard.jpg");
        if (here()) this.setForm((ff) => ({ evidence: [...ff.evidence, ...imgs] }));
      } catch (err) {
        failed = err instanceof TypeError ? "Tidak dapat menghubungi server. Periksa koneksi internet." : (err as Error).message || "Gagal mengunggah gambar";
      }
      if (here()) this.setState((s) => ({ uploads: Math.max(0, s.uploads - 1) }));
    }
    // Upload errors explain their cause (see explainUploadError) — long enough
    // to need more than the default toast time to read.
    if (failed) this.flash(failed, { ms: 9000, tone: "error" });
  }
  /** Minutes of a meeting: one PDF, kept as link evidence so reports and shares show it. */
  async addNotulen(file: File) {
    if (file.type !== "application/pdf") return this.flash("Notulen harus berupa berkas PDF", { tone: "error" });
    if (file.size > 4 * 1024 * 1024) return this.flash("Notulen maksimal 4 MB. Perkecil dulu, atau tempel tautannya di Bukti dukung.", { ms: 7000, tone: "error" });
    const seq = this.formSeq;
    const here = () => this.mounted && seq === this.formSeq && !!this.state.form;
    this.setState((s) => ({ uploads: s.uploads + 1 }));
    try {
      const [up] = await this.uploadOne(file, file.name);
      const doc: Evidence = { id: up.id, type: "link", name: `Notulen: ${file.name}`, url: imageUrl(up as EvidenceImage), notulen: true };
      if (here()) this.setForm((ff) => ({ evidence: [...ff.evidence.filter((e) => !isNotulen(e)), doc] }));
    } catch (err) {
      this.flash(err instanceof TypeError ? "Tidak dapat menghubungi server. Periksa koneksi internet." : (err as Error).message || "Gagal mengunggah notulen", { ms: 9000, tone: "error" });
    }
    if (here()) this.setState((s) => ({ uploads: Math.max(0, s.uploads - 1) }));
  }
  pasteImages(e: ClipboardEvent) {
    const files = Array.from(e.clipboardData?.items || [])
      .filter((it) => it.kind === "file" && /^image\//.test(it.type))
      .map((it) => it.getAsFile())
      .filter((f): f is File => !!f);
    if (!files.length) return;
    e.preventDefault();
    this.addImages(files);
  }

  // ---------- Rencana Kinerja & Periode ----------
  saveCat(d: CatDraft) {
    const name = d.name.trim();
    if (!name) {
      this.setState({ dialogError: "Isi nama rencana kinerja." });
      return;
    }
    const next: Category = { id: d.id || uid(), name, color: d.color, groupId: d.groupId || undefined };
    const categories = d.id ? this.state.categories.map((c) => (c.id === d.id ? next : c)) : [...this.state.categories, next];
    this.commitData({ categories, catDialog: null }, () =>
      this.flash(d.id ? "Rencana kinerja diperbarui" : "Rencana kinerja ditambahkan", { tone: "success" }),
    );
  }
  async deleteCat(id: string) {
    const used = this.state.activities.filter((a) => a.categoryId === id).length;
    const ok = await this.confirm({
      title: "Hapus rencana kinerja ini?",
      body: used ? `${used} kegiatan akan menjadi “Tanpa Kategori”. Kegiatannya sendiri tidak dihapus.` : "Belum ada kegiatan yang memakainya.",
      action: "Hapus",
      danger: true,
    });
    if (!ok) return;
    this.commitData(
      { categories: this.state.categories.filter((c) => c.id !== id), ...(this.state.filterCat === id ? { filterCat: "all" } : {}) },
      () => this.flash("Rencana kinerja dihapus", { tone: "success" }),
    );
  }
  saveGroup(d: GroupDraft) {
    const name = d.name.trim();
    const err = validateGroupRange(this.state.groups, d.startDate, d.endDate, { name, excludeId: d.id || undefined });
    if (err) {
      this.setState({ dialogError: err });
      return;
    }
    const next: Group = { id: d.id || uid(), name, startDate: d.startDate, endDate: d.endDate };
    const groups = d.id ? this.state.groups.map((g) => (g.id === d.id ? next : g)) : [...this.state.groups, next];
    this.commitData({ groups, groupDialog: null }, () => this.flash(d.id ? "Periode diperbarui" : "Periode ditambahkan", { tone: "success" }));
  }
  async deleteGroup(id: string) {
    const assigned = this.state.categories.filter((c) => c.groupId === id).length;
    const ok = await this.confirm({
      title: "Hapus periode ini?",
      body: assigned
        ? `${assigned} rencana kinerja akan menjadi “Tanpa periode” dan tidak bisa dipilih sampai diberi periode lain.`
        : "Belum ada rencana kinerja di periode ini.",
      action: "Hapus",
      danger: true,
    });
    if (!ok) return;
    this.commitData(
      {
        groups: this.state.groups.filter((g) => g.id !== id),
        categories: this.state.categories.map((c) => (c.groupId === id ? { ...c, groupId: undefined } : c)),
      },
      () => this.flash("Periode dihapus", { tone: "success" }),
    );
  }

  // ---------- share links handed out ----------
  loadShares() {
    this.setState({ sharesBusy: true, sharesError: null });
    this.api("/api/shares", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Gagal memuat daftar tautan.");
        return j as { shares: ShareLink[] };
      })
      .then((j) => {
        if (this.mounted) this.setState({ shares: j.shares, sharesBusy: false });
      })
      .catch((err) => {
        if (!this.mounted) return;
        const msg =
          err instanceof TypeError
            ? "Tidak dapat menghubungi server. Periksa koneksi internet."
            : err.message || "Gagal memuat daftar tautan.";
        this.setState({ sharesBusy: false, sharesError: msg });
      });
  }
  /** Insert or replace a link in the loaded list, keeping newest first. */
  upsertShare(link: ShareLink) {
    this.setState((s) =>
      s.shares
        ? {
            shares: [link, ...s.shares.filter((x) => x.token !== link.token)].sort((a, b) =>
              a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
            ),
          }
        : null,
    );
  }
  /**
   * Adds a link to Daftar Tautan as it is copied / opened from the Bagikan
   * panel (the server dedupes by token, and re-activates a revoked one). The
   * link works either way, so a failure only costs its place in the list.
   */
  recordShare(token: string) {
    if (this.recordingShares.has(token)) return;
    this.recordingShares.add(token);
    this.api("/api/shares", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Gagal mencatat tautan.");
        return j as { share: ShareLink };
      })
      .then((j) => {
        if (this.mounted) this.upsertShare(j.share);
      })
      .catch(() => {
        if (this.mounted) this.flash("Tautan belum tercatat di Tautan Bagikan", { tone: "error" });
      })
      .finally(() => this.recordingShares.delete(token));
  }
  async revokeShare(link: ShareLink, revoked: boolean) {
    if (
      revoked &&
      !(await this.confirm({
        title: "Cabut tautan ini?",
        body: `Siapa pun yang memegang tautan “${link.title}” tidak bisa membukanya lagi. Tautan bisa diaktifkan lagi nanti.`,
        action: "Cabut",
        danger: true,
      }))
    )
      return;
    this.api("/api/shares", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: link.id, revoked }),
    })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Gagal memperbarui tautan.");
        return j as { share: ShareLink };
      })
      .then((j) => {
        if (!this.mounted) return;
        this.upsertShare(j.share);
        this.flash(revoked ? "Tautan dicabut" : "Tautan diaktifkan lagi", { tone: "success" });
      })
      .catch((err) => this.flash(err.message || "Gagal memperbarui tautan", { tone: "error" }));
  }

  // ---------- export / import ----------
  saveBlob(blob: Blob, name: string) {
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }
  async download(url: string, fallbackName: string, busy: string, done: string) {
    this.flash(busy, { ms: 20000 });
    try {
      const res = await this.api(url);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Gagal mengunduh berkas.");
      }
      const hit = (res.headers.get("Content-Disposition") || "").match(/filename="?([^"]+)"?/);
      this.saveBlob(await res.blob(), hit ? hit[1] : fallbackName);
      this.flash(done, { tone: "success" });
    } catch (err) {
      this.flash((err as Error).message || "Gagal mengunduh berkas", { tone: "error" });
    }
  }
  exportExcel() {
    this.download("/api/export", "jurnal-kegiatan.xlsx", "Menyiapkan berkas Excel…", "Berkas Excel diunduh");
  }
  downloadTemplate() {
    this.download("/api/template", "template-jurnal-kegiatan.xlsx", "Menyiapkan template…", "Template diunduh");
  }
  /** CSV of the rows currently listed, in the order shown. */
  exportCsv(ids: string[]) {
    const byId = new Map(this.state.activities.map((a) => [a.id, a]));
    const acts = ids.map((id) => byId.get(id)).filter((a): a is Activity => !!a);
    const csv = toCsv(acts, catMap(this.state.categories));
    this.saveBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `jurnal-kegiatan-${todayISO()}.csv`);
    this.flash(`${acts.length} kegiatan diekspor ke CSV`, { tone: "success" });
  }
  async importExcel(file: File) {
    if (!/\.xlsx$/i.test(file.name)) {
      this.flash("Format harus .xlsx (Excel)", { tone: "error" });
      return;
    }
    const ok = await this.confirm({
      title: "Gabungkan berkas ini ke jurnal?",
      body: `${file.name}: baris dengan ID yang cocok diperbarui, baris baru ditambahkan. Tidak ada kegiatan yang dihapus.`,
      action: "Impor",
    });
    if (!ok) return;
    this.flash("Mengimpor…", { ms: 60000 });
    const fd = new FormData();
    fd.append("file", file);
    try {
      const r = await this.api("/api/import", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Gagal mengimpor.");
      // Server already persisted the merge. Adopt it — or, if edits are still
      // waiting to be saved here, fold them on top and save the result.
      const data = toJournal(j.data);
      const rev = typeof j.rev === "string" ? j.rev : null;
      if (this.dirty && rev) {
        this.mergeRemote(data, rev);
        this.setState({}, () => this.dirty && this.flushSave());
      } else {
        this.applyRemote(data, rev, false);
      }
      this.flash(`Impor selesai — jurnal kini berisi ${j.counts.activities} kegiatan`, { tone: "success", ms: 5000 });
    } catch (err) {
      this.flash((err as Error).message || "Gagal mengimpor", { tone: "error" });
    }
  }

  // ---------- share ----------
  reportCfg(from: string, to: string): ShareConfig {
    return { title: "Laporan Kegiatan Kerja", from, to, stats: true, timeline: true, hourly: true, grid: true, table: true, report: true };
  }
  openShare(range?: { from: string; to: string }) {
    const t = new Date();
    const from = range?.from || toISO(new Date(t.getFullYear(), t.getMonth(), 1));
    const to = range?.to || todayISO();
    this.setState(
      { shareOpen: true, drawerOpen: false, shareCfg: this.reportCfg(from, to), shareToken: null, shareError: null },
      () => this.refreshShareToken(),
    );
  }
  closeShare() {
    if (this.shareTokenTimer) clearTimeout(this.shareTokenTimer);
    this.setState({ shareOpen: false });
  }
  setCfg(patch: Partial<ShareConfig>) {
    this.setState(
      (s) => (s.shareCfg ? ({ shareCfg: { ...s.shareCfg, ...patch } } as State) : null),
      () => this.refreshShareToken(),
    );
  }
  /**
   * Debounced fetch of a fresh signed token from /api/share whenever shareCfg
   * changes. Signing happens server-side (SHARE_TOKEN_SECRET never reaches the
   * client) so the date range in the resulting link can't be widened by tampering
   * with the URL — see lib/shareToken.ts.
   */
  refreshShareToken() {
    const cfg = this.state.shareCfg;
    if (!cfg) return;
    if (this.shareTokenTimer) clearTimeout(this.shareTokenTimer);
    this.setState({ shareToken: null, shareTokenBusy: true, shareError: null });
    const seq = ++this.shareTokenSeq;
    this.shareTokenTimer = setTimeout(() => {
      this.api("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfg),
      })
        .then(async (r) => {
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || "Gagal membuat tautan.");
          return j as { token: string };
        })
        .then((j) => {
          if (!this.mounted || seq !== this.shareTokenSeq) return;
          this.setState({ shareToken: j.token, shareTokenBusy: false });
        })
        .catch((err) => {
          if (!this.mounted || seq !== this.shareTokenSeq) return;
          // A network failure surfaces as a bare TypeError ("Failed to fetch").
          const msg =
            err instanceof TypeError
              ? "Tidak dapat menghubungi server. Periksa koneksi internet."
              : err.message || "Gagal membuat tautan Bagikan.";
          this.setState({ shareTokenBusy: false, shareError: msg });
        });
    }, 350);
  }
  copyUrl(url: string) {
    const fail = () => this.flash("Tidak bisa menyalin otomatis — salin manual dari kotak tautan", { tone: "error" });
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => this.flash("Tautan disalin", { tone: "success" }), fail);
    } else fail();
  }
  shCopy() {
    if (!this.state.shareToken) return;
    this.copyUrl(shareLinkUrl(this.state.shareToken));
    this.recordShare(this.state.shareToken);
  }
  /** Open the public link in a new tab — exactly what a recipient will see. */
  shOpen() {
    if (!this.state.shareToken) return;
    window.open(shareLinkUrl(this.state.shareToken), "_blank", "noopener");
    this.recordShare(this.state.shareToken);
  }
  /** Printable report (Cetak / PDF) for a title and range. */
  openPrint(cfg: ShareConfig) {
    this.setState({ printCfg: cfg, shareOpen: false });
    window.scrollTo(0, 0);
  }

  // ---------- preferences ----------
  /** Pass the click so the new theme reveals outward from the button. */
  toggleTheme = (at?: { clientX: number; clientY: number }) => {
    runThemeTransition(at, () => {
      const theme: Theme = this.state.theme === "dark" ? "light" : "dark";
      applyTheme(theme);
      writePrefs({ theme });
      this.setState({ theme });
    });
  };
  /** The public view keeps only the theme, so browsing a shared link never
      changes how the owner's own app opens. */
  savePref(p: Parameters<typeof writePrefs>[0]) {
    if (!this.props.shared) writePrefs(p);
  }

  // ---------- what the views may call ----------
  private actions: Actions = {
    open: (id) => this.setState({ detailId: id }),
    edit: (id) => this.openEdit(id),
    duplicate: (id) => {
      const a = this.byId(id);
      if (a) this.duplicate(this.formOf(a));
    },
    remove: (id) => this.removeActivity(id),
    create: (prefill) => this.openNew(prefill),
    openDay: (iso) => this.setState({ dayView: iso, navDir: "none" }),
    openImages: (images, index, title) => images.length && this.setState({ lightbox: { images: images.slice(), index, title } }),
    goto: (s) => this.navigate(s),
    showJournal: (f) => {
      this.clearSearch();
      this.setFilter({ cat: "all", completeness: "all", range: null, ...f });
      this.navigate("journal");
    },
    setSearch: (v) => this.setSearch(v),
    setFilter: (f) => this.setFilter(f),
    clearFilters: () => this.clearFilters(),
    setView: (view) => {
      this.setState({ view });
      this.savePref({ view });
    },
    setSort: (sort) => {
      this.setState({ sort, page: 1 });
      this.savePref({ sort });
    },
    setPage: (page) => this.setState({ page }),
    setPageSize: (pageSize) => {
      this.setState({ pageSize, page: 1 });
      this.savePref({ pageSize });
    },
    setCalMode: (calMode) => {
      this.setState({ calMode, navDir: "none" });
      this.savePref({ calMode });
    },
    setCalDate: (iso) => this.setCalDate(iso),
    stepDate: (delta) => this.stepDate(delta),
    setDashRange: (dashRange) => this.setState({ dashRange }),
    setReportRange: (reportRange) => this.setState({ reportRange }),
    exportExcel: () => this.exportExcel(),
    exportCsv: (ids) => this.exportCsv(ids),
    share: (range) => this.openShare(range),
    print: (r) => this.openPrint(this.reportCfg(r.from, r.to)),
    editCat: (catDialog) => this.setState({ catDialog, dialogError: null }),
    deleteCat: (id) => this.deleteCat(id),
    editGroup: (groupDialog) => this.setState({ groupDialog, dialogError: null }),
    deleteGroup: (id) => this.deleteGroup(id),
    loadShares: () => this.loadShares(),
    copyUrl: (url) => this.copyUrl(url),
    revokeShare: (link, revoked) => this.revokeShare(link, revoked),
  };

  /** Default range: the running periode, else this year — a calendar month would
      sit empty every time a new one starts. */
  defaultRange(): RangeState {
    const { activities, groups } = this.state;
    const preset = currentGroup(groups) ? "period" : "year";
    return { preset, ...presetRange(preset, activities, groups)! };
  }

  // ===================================================================
  // RENDER
  // ===================================================================
  render() {
    const s = this.state;
    const shared = this.props.shared;
    const isMobile = s.width < MOBILE_MAX;
    const section = this.section();
    const journal = { activities: s.activities, categories: s.categories, groups: s.groups };

    if (s.printCfg) {
      return (
        <ReportView report={buildReport(journal, s.printCfg)} onToggleTheme={this.toggleTheme} onBack={() => this.setState({ printCfg: null })} />
      );
    }

    return (
      <>
        <AppShell
          section={section}
          sections={shared ? SHARED_SECTIONS : OWNER_SECTIONS}
          onNavigate={(x) => this.navigate(x)}
          title={shared ? shared.title : "Jurnal Kegiatan"}
          subtitle={shared ? rangeLabel(shared.from, shared.to) : "Bukti Dukung SKP"}
          shared={!!shared}
          sync={s.sync}
          loading={!s.loaded || !!s.error}
          collapsed={s.railCollapsed}
          onToggleCollapsed={() => {
            applyRail(!s.railCollapsed);
            this.setState({ railCollapsed: !s.railCollapsed });
            this.savePref({ railCollapsed: !s.railCollapsed });
          }}
          drawerOpen={s.drawerOpen && isMobile}
          onDrawer={(drawerOpen) => this.setState({ drawerOpen })}
          theme={s.theme}
          onToggleTheme={this.toggleTheme}
          onNew={() => this.openNew()}
          onShare={() => this.openShare()}
          onLogout={() => this.logout()}
          banner={shared?.demo ? <DemoBanner /> : undefined}
        >
          {!s.loaded ? (
            <SectionSkeleton section={section} />
          ) : s.error ? (
            <LoadError message={s.error} onRetry={() => this.setState({ loaded: false, error: null }, () => this.load())} />
          ) : (
            // Keyed on the section: each page fades up as it arrives.
            <m.div key={section} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
              {this.renderSection(section, isMobile)}
            </m.div>
          )}
        </AppShell>

        {/* Each overlay sits in a <Presence> so closing plays its exit animation
            (the last frame is kept mounted for a moment; see Motion.tsx). */}
        <Presence show={!!s.dayView}>
          {s.dayView && (
            <DayPanel
              iso={s.dayView}
              {...journal}
              filters={this.sharedFilters()}
              actions={this.actions}
              navDir={s.navDir}
              readOnly={!!shared}
              isMobile={isMobile}
              onClose={() => this.setState({ dayView: null })}
            />
          )}
        </Presence>
        <Presence show={!!s.detailId}>
          {s.detailId && this.byId(s.detailId) && (
            <ActivityDetail
              activity={this.byId(s.detailId)!}
              categories={s.categories}
              actions={this.actions}
              readOnly={!!shared}
              isMobile={isMobile}
              onClose={() => this.setState({ detailId: null })}
            />
          )}
        </Presence>
        <Presence show={s.editorOpen && !!s.form}>
          {s.editorOpen && s.form && (
            <ActivityEditor
              form={s.form}
              errors={s.formErrors}
              editing={!!s.editingId}
              draftNote={s.draftNote}
              uploads={s.uploads}
              categories={s.categories}
              groups={s.groups}
              isMobile={isMobile}
              onChange={(p) => this.setForm(p)}
              onSubmit={() => this.saveForm()}
              onClose={() => this.requestCloseEditor()}
              onDelete={() => s.editingId && this.removeActivity(s.editingId)}
              onDuplicate={() => s.form && this.duplicate(s.form)}
              onAddLink={() => this.addLink()}
              onAddImages={(files) => this.addImages(files)}
              onAddNotulen={(file) => this.addNotulen(file)}
              onOpenImage={this.actions.openImages}
              onManage={() => {
                if (this.requestCloseEditor(true)) this.navigate("plans");
              }}
              onResumeDraft={() => this.resumeDraft()}
              onDiscardDraft={() => this.discardDraft()}
            />
          )}
        </Presence>
        <Presence show={s.shareOpen && !!s.shareCfg}>
          {s.shareOpen && s.shareCfg && (
            <SharePanel
              cfg={s.shareCfg}
              {...journal}
              url={s.shareToken ? shareLinkUrl(s.shareToken) : ""}
              busy={s.shareTokenBusy}
              error={s.shareError}
              isMobile={isMobile}
              onChange={(p) => this.setCfg(p)}
              onRetry={() => this.refreshShareToken()}
              onCopy={() => this.shCopy()}
              onCopied={() => s.shareToken && this.recordShare(s.shareToken)}
              onOpen={() => this.shOpen()}
              onPrint={() => s.shareCfg && this.openPrint(s.shareCfg)}
              onLinks={() => this.navigate("links")}
              onClose={() => this.closeShare()}
            />
          )}
        </Presence>
        <Presence show={!!s.catDialog}>
          {s.catDialog && (
            <CatDialog draft={s.catDialog} groups={s.groups} error={s.dialogError} isMobile={isMobile} onChange={(p) => this.setState((x) => (x.catDialog ? { catDialog: { ...x.catDialog, ...p }, dialogError: null } : null))} onSave={() => s.catDialog && this.saveCat(s.catDialog)} onClose={() => this.setState({ catDialog: null })} />
          )}
        </Presence>
        <Presence show={!!s.groupDialog}>
          {s.groupDialog && (
            <GroupDialog draft={s.groupDialog} error={s.dialogError} isMobile={isMobile} onChange={(p) => this.setState((x) => (x.groupDialog ? { groupDialog: { ...x.groupDialog, ...p }, dialogError: null } : null))} onSave={() => s.groupDialog && this.saveGroup(s.groupDialog)} onClose={() => this.setState({ groupDialog: null })} />
          )}
        </Presence>
        <Presence show={!!s.lightbox}>
          {s.lightbox && <Lightbox state={s.lightbox} onClose={() => this.setState({ lightbox: null })} />}
        </Presence>
        <Presence show={!!s.confirm} exitMs={220}>
          {s.confirm && <ConfirmDialog options={s.confirm} isMobile={isMobile} onAnswer={this.closeConfirm} />}
        </Presence>
        {/* The live region has to exist before the message for it to be read out. */}
        <div aria-live="polite">
          <Presence show={!!s.toast} exitMs={240}>
            {s.toast && <Toast key={s.toastSeq} toast={s.toast} onClose={this.dismissToast} aboveTabs={isMobile && !this.overlayOpen()} />}
          </Presence>
        </div>
      </>
    );
  }

  renderSection(section: Section, isMobile: boolean) {
    const s = this.state;
    const { activities, categories, groups } = s;
    const journal = { activities, categories, groups, actions: this.actions };
    const readOnly = !!this.props.shared;
    switch (section) {
      case "dashboard":
        return <Dashboard {...journal} range={s.dashRange || this.defaultRange()} recentId={s.recentId} />;
      case "journal":
        return (
          <JournalPage
            {...journal}
            view={s.view}
            sort={s.sort}
            page={s.page}
            pageSize={s.pageSize}
            search={s.search}
            searching={s.searching}
            query={s.searchApplied}
            cat={s.filterCat}
            completeness={s.completeness}
            range={s.filterRange}
            recentId={s.recentId}
            readOnly={readOnly}
            isMobile={isMobile}
          />
        );
      case "calendar":
        return (
          <CalendarView
            {...journal}
            mode={s.calMode}
            date={s.calDate}
            navDir={s.navDir}
            filters={this.sharedFilters()}
            nearest={this.nearestMatch(s.calDate)}
            search={s.search}
            searching={s.searching}
            readOnly={readOnly}
            isMobile={isMobile}
          />
        );
      case "reports":
        return <ReportsPage {...journal} range={s.reportRange || this.defaultRange()} />;
      case "plans":
        return <PlansPage {...journal} />;
      case "links":
        return <SharesPage {...journal} shares={s.shares} busy={s.sharesBusy} error={s.sharesError} />;
      case "settings":
        return (
          <SettingsPage
            theme={s.theme}
            onToggleTheme={this.toggleTheme}
            view={s.view}
            pageSize={s.pageSize}
            calMode={s.calMode}
            actions={this.actions}
            counts={{ activities: activities.length, categories: categories.length, groups: groups.length }}
            sync={s.sync}
            onSyncNow={() => (this.dirty ? this.flushSave() : this.poll())}
            onTemplate={() => this.downloadTemplate()}
            onImport={(f) => this.importExcel(f)}
            onLogout={() => this.logout()}
          />
        );
    }
  }
}

function DemoBanner() {
  return (
    <div className="jkk-noprint flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-sep bg-accent-soft px-4 py-2.5 text-center text-sm text-text-2">
      <span className="font-medium text-text">Contoh tampilan publik</span>
      <span>
        Data fiktif. Laporan asli dibagikan lewat tombol <b className="font-medium">Bagikan</b> dan bisa dibuka siapa pun yang memegang tautannya, hanya untuk rentang tanggal yang dipilih.
      </span>
      <a href="/login" className="whitespace-nowrap font-medium text-accent-text">Masuk ke jurnal</a>
    </div>
  );
}

/** Normalise an /api/data (or import / 409) payload into JournalData. */
function toJournal(raw: { activities?: unknown; categories?: unknown; groups?: unknown } | null): JournalData {
  return {
    activities: Array.isArray(raw?.activities) ? (raw!.activities as Activity[]) : [],
    categories: Array.isArray(raw?.categories) ? (raw!.categories as Category[]) : [],
    groups: Array.isArray(raw?.groups) ? (raw!.groups as Group[]) : [],
  };
}

/** A pasted address as evidence; null unless it is a plausible web address. */
function parseLink(raw: string): Evidence | null {
  const text = raw.trim();
  const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const u = new URL(url);
    if (!/\./.test(u.hostname) || /\s/.test(text)) return null;
    return { id: uid(), type: "link", name: u.hostname.replace(/^www\./, ""), url };
  } catch {
    return null;
  }
}

/** Date the public view opens on: the range's latest activity (clamped into it), else its end. */
function sharedAnchor(sh: SharedJournal): string {
  let best = "";
  for (const a of sh.data.activities) {
    const d = a.startDate < sh.from ? sh.from : a.startDate;
    if (d <= sh.to && d > best) best = d;
  }
  return best || sh.to;
}
