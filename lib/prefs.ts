// UI preferences, kept per device in localStorage (never synced).
export const PREFS_KEY = "jkk:prefs:v1";

export type Theme = "light" | "dark";
export type JournalView = "table" | "list" | "grid";
export type CalMode = "month" | "week" | "day";
export type Prefs = {
  theme: Theme;
  /** Older versions also stored "calendar" / "hourly" here; those are ignored. */
  view: JournalView;
  calMode: CalMode;
  sort: string;
  pageSize: number;
  railCollapsed: boolean;
};

export function readPrefs(): Partial<Prefs> {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {};
    if (!["table", "list", "grid"].includes(p.view)) delete p.view;
    if (!["month", "week", "day"].includes(p.calMode)) delete p.calMode;
    return p;
  } catch {
    return {};
  }
}

export function writePrefs(patch: Partial<Prefs>) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), ...patch }));
  } catch {
    /* private mode / quota — preferences just don't stick */
  }
}

/** Mirrors app/layout.tsx's pre-paint script (see .jkk-rail in globals.css). */
export function applyRail(collapsed: boolean) {
  document.documentElement.dataset.rail = collapsed ? "narrow" : "";
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}
