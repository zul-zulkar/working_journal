"use client";

import React from "react";
import type { ReactNode } from "react";
import {
  CalendarDays, ChartNoAxesColumn, ChevronsUpDown, CircleAlert, CircleCheck, LayoutDashboard, Link2, LogOut, Menu as MenuIcon,
  Moon, NotebookPen, PanelLeft, Plus, RefreshCw, Settings, Share2, Sun, Target, X,
} from "lucide-react";
import * as m from "motion/react-m";
import { SECTIONS } from "@/lib/nav";
import type { Section } from "@/lib/nav";
import type { Theme } from "@/lib/prefs";
import { Presence } from "../Motion";
import { Button, IconButton, cx } from "../ui/primitives";
import { DropdownMenu, MenuItem, MenuLabel, MenuSeparator } from "../ui/overlays";

const ICON: Record<Section, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  journal: NotebookPen,
  calendar: CalendarDays,
  reports: ChartNoAxesColumn,
  plans: Target,
  links: Link2,
  settings: Settings,
};

export type SyncState = "ok" | "saving" | "error";
const SYNC: Record<SyncState, { label: string; hint: string }> = {
  ok: { label: "Tersimpan", hint: "Tersimpan · otomatis diperbarui dari perangkat lain" },
  saving: { label: "Menyimpan", hint: "Menyimpan perubahan ke spreadsheet" },
  error: { label: "Belum tersimpan", hint: "Belum tersimpan — mencoba lagi otomatis" },
};

export type ShellProps = {
  section: Section;
  /** Sections offered here; the public view only has two. */
  sections: Section[];
  onNavigate: (s: Section) => void;
  title: string;
  subtitle: string;
  /** Public read-only view: no saving, no account, no create button. */
  shared: boolean;
  sync: SyncState;
  loading?: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  drawerOpen: boolean;
  onDrawer: (open: boolean) => void;
  theme: Theme;
  onToggleTheme: (at?: { clientX: number; clientY: number }) => void;
  onNew: () => void;
  onShare: () => void;
  onLogout: () => void;
  banner?: ReactNode;
  children: ReactNode;
};

export default function AppShell(p: ShellProps) {
  const wide = !p.collapsed;
  return (
    <>
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        Lewati ke konten
      </a>
      {p.banner}
      <div className="flex min-h-dvh">
        {/* Phone vs desktop chrome is pure CSS, so the server render already fits. */}
          <aside
            className={cx(
              "jkk-noprint sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sep bg-surface-2 transition-[width] duration-200 ease-out md:flex",
              wide ? "w-[236px]" : "w-[60px]",
              !p.shared && "jkk-rail",
            )}
          >
            <div className={cx("flex h-14 shrink-0 items-center gap-2.5", wide ? "px-3.5" : "justify-center")}>
              <Logo />
              {wide && <Brand title={p.title} subtitle={p.subtitle} />}
            </div>
            <NavList {...p} wide={wide} indicator="rail" />
            <div className={cx("border-t border-sep p-2", !wide && "flex justify-center")}>
              {p.shared ? (
                wide && <p className="m-0 px-2 py-1 text-xs text-text-3">Hanya-baca · dibagikan dari Jurnal Kegiatan</p>
              ) : (
                <AccountMenu {...p} wide={wide} side="top" />
              )}
            </div>
          </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar {...p} />
          <main id="konten" tabIndex={-1} className="w-full flex-1 px-4 pb-28 pt-5 outline-none md:px-7 md:pb-12 md:pt-7">
            {p.children}
          </main>
        </div>
      </div>

      <TabBar {...p} />

      <Presence show={p.drawerOpen}>
        <div className="jkk-scrim fixed inset-0 z-50 md:hidden" onClick={() => p.onDrawer(false)}>
          <aside
            className="jkk-drawer absolute inset-y-0 left-0 flex w-[84%] max-w-[300px] flex-col bg-surface shadow-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center gap-2.5 px-4">
              <Logo />
              <Brand title={p.title} subtitle={p.subtitle} />
              <IconButton label="Tutup menu" onClick={() => p.onDrawer(false)}><X className="h-5 w-5" /></IconButton>
            </div>
            <NavList {...p} wide indicator="drawer" />
            <div className="border-t border-sep p-2 pb-[calc(8px+env(safe-area-inset-bottom,0px))]">
              <DrawerButton icon={p.theme === "dark" ? <Sun /> : <Moon />} onClick={(e) => p.onToggleTheme(e)}>
                {p.theme === "dark" ? "Mode terang" : "Mode gelap"}
              </DrawerButton>
              {!p.shared && <DrawerButton icon={<LogOut />} onClick={p.onLogout}>Keluar</DrawerButton>}
            </div>
          </aside>
        </div>
      </Presence>
    </>
  );
}

function DrawerButton({ icon, onClick, children }: { icon: ReactNode; onClick: (e: React.MouseEvent) => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-control px-2.5 text-base text-text-2 hover:bg-fill [&_svg]:h-[18px] [&_svg]:w-[18px]">
      {icon}
      {children}
    </button>
  );
}

function Logo() {
  return (
    <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-accent text-white">
      {/* A day page with one entry ticked off. */}
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 2.8h10a1.4 1.4 0 0 1 1.4 1.4v11.6a1.4 1.4 0 0 1-1.4 1.4H5a1.4 1.4 0 0 1-1.4-1.4V4.200A1.4 1.4 0 0 1 5 2.800Z" />
        <path d="m6.900 7.700 1.300 1.300 2.500-2.600M7 13.200h6" />
      </svg>
    </span>
  );
}

function Brand({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="m-0 truncate text-sm font-semibold leading-tight text-text" title={title}>{title}</p>
      <p className="m-0 truncate text-xs text-text-3">{subtitle}</p>
    </div>
  );
}

/** Plain links, so middle-click / copy address work; a normal click stays client-side. */
function navProps(s: Section, p: Pick<ShellProps, "shared" | "onNavigate">) {
  return {
    href: p.shared ? undefined : SECTIONS[s].path,
    role: p.shared ? ("button" as const) : undefined,
    tabIndex: 0,
    onClick: (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      p.onNavigate(s);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (p.shared && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        p.onNavigate(s);
      }
    },
  };
}

function NavList(p: ShellProps & { wide: boolean; indicator: string }) {
  const groups = (["main", "manage"] as const).map((g) => ({ g, items: p.sections.filter((s) => SECTIONS[s].group === g) })).filter((x) => x.items.length);
  return (
    <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto overscroll-contain px-2 py-2">
      {groups.map(({ g, items }) => (
        <div key={g} className={cx(g === "manage" && "mt-5")}>
          {g === "manage" && (p.wide ? <p className="m-0 mb-1 px-2.5 text-xs text-text-3">Kelola</p> : <div className="mx-2 mb-2 h-px bg-sep" />)}
          <ul className="m-0 list-none space-y-0.5 p-0">
            {items.map((s) => {
              const on = s === p.section;
              const Icon = ICON[s];
              return (
                <li key={s}>
                  <a
                    {...navProps(s, p)}
                    aria-current={on ? "page" : undefined}
                    title={p.wide ? undefined : SECTIONS[s].label}
                    aria-label={SECTIONS[s].label}
                    className={cx(
                      "relative flex h-9 cursor-pointer items-center gap-2.5 rounded-control text-sm no-underline transition-colors duration-150 max-md:h-11 max-md:text-base",
                      p.wide ? "px-2.5" : "justify-center",
                      on ? "font-medium text-text" : "text-text-2 hover:bg-fill hover:text-text",
                    )}
                  >
                    {on && (
                      <m.span
                        layoutId={`nav-${p.indicator}`}
                        transition={{ type: "spring", stiffness: 520, damping: 42 }}
                        className="absolute inset-0 rounded-control border border-sep bg-surface shadow-card"
                      />
                    )}
                    <Icon aria-hidden className={cx("relative h-[17px] w-[17px] shrink-0", on ? "text-accent-text" : "text-text-3")} strokeWidth={1.8} />
                    {p.wide && <span className="relative truncate">{SECTIONS[s].label}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function AccountMenu(p: ShellProps & { wide: boolean; side: "top" | "bottom" }) {
  return (
    <DropdownMenu
      align="start"
      side={p.side}
      width={212}
      trigger={
        <button
          type="button"
          aria-label="Menu akun"
          className={cx(
            "flex cursor-pointer items-center gap-2.5 rounded-control text-left hover:bg-fill",
            p.wide ? "w-full px-1.5 py-1.5" : "h-10 w-10 justify-center",
          )}
        >
          <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-sep-2 bg-surface text-xs font-semibold text-text-2">PJ</span>
          {p.wide && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium leading-tight text-text">Pemilik jurnal</span>
                <span className="block truncate text-xs text-text-3">Sesi kata sandi</span>
              </span>
              <ChevronsUpDown aria-hidden className="h-4 w-4 text-text-3" />
            </>
          )}
        </button>
      }
    >
      <MenuLabel>Pemilik jurnal</MenuLabel>
      <MenuItem icon={<Settings />} onSelect={() => p.onNavigate("settings")}>Pengaturan</MenuItem>
      <MenuItem icon={p.theme === "dark" ? <Sun /> : <Moon />} onSelect={() => p.onToggleTheme()}>
        {p.theme === "dark" ? "Mode terang" : "Mode gelap"}
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={<LogOut />} onSelect={p.onLogout}>Keluar</MenuItem>
    </DropdownMenu>
  );
}

function SyncPill({ sync }: { sync: SyncState }) {
  const Icon = sync === "ok" ? CircleCheck : sync === "saving" ? RefreshCw : CircleAlert;
  return (
    <span
      role="status"
      title={SYNC[sync].hint}
      className={cx("inline-flex h-8 items-center gap-1.5 whitespace-nowrap px-1.5 text-xs", sync === "error" ? "font-medium text-danger" : "text-text-3")}
    >
      <Icon aria-hidden className={cx("h-3.5 w-3.5", sync === "ok" && "text-ok", sync === "saving" && "jkk-spinner animate-spin")} />
      <span className={cx(sync !== "error" && "max-md:sr-only")}>{SYNC[sync].label}</span>
    </span>
  );
}

function Topbar(p: ShellProps) {
  const meta = SECTIONS[p.section];
  return (
    <div className="jkk-noprint sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-sep bg-[color-mix(in_srgb,var(--bg)_86%,transparent)] px-2.5 backdrop-blur-md md:gap-3 md:px-4">
      <IconButton className="md:hidden" label="Buka menu" onClick={() => p.onDrawer(true)}><MenuIcon className="h-5 w-5" /></IconButton>
      <IconButton className="max-md:hidden" size="sm" label={p.collapsed ? "Lebarkan sidebar" : "Ciutkan sidebar"} aria-expanded={!p.collapsed} onClick={p.onToggleCollapsed}>
        <PanelLeft className="h-[17px] w-[17px]" />
      </IconButton>
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="m-0 flex list-none items-center gap-1.5 p-0 text-sm">
          <li className="flex min-w-0 items-center gap-1.5 text-text-3 max-md:hidden">
              {meta.group === "manage" ? (
                <span>Kelola</span>
              ) : p.section !== p.sections[0] ? (
                <a {...navProps(p.sections[0], p)} className="cursor-pointer truncate text-text-3 no-underline hover:text-text">{SECTIONS[p.sections[0]].label}</a>
              ) : (
                <span className="truncate">{p.title}</span>
              )}
              <span aria-hidden>/</span>
          </li>
          <li aria-current="page" className="truncate font-medium text-text max-md:text-md max-md:font-semibold">{meta.label}</li>
        </ol>
      </nav>
      {!p.shared && !p.loading && <SyncPill sync={p.sync} />}
      <IconButton className="max-md:hidden" size="sm" label={p.theme === "dark" ? "Mode terang" : "Mode gelap"} onClick={(e) => p.onToggleTheme(e)}>
        {p.theme === "dark" ? <Sun className="h-[17px] w-[17px]" /> : <Moon className="h-[17px] w-[17px]" />}
      </IconButton>
      {!p.shared && (
        <>
          <IconButton className="md:hidden" label="Bagikan laporan" onClick={p.onShare} disabled={p.loading}><Share2 className="h-[18px] w-[18px]" /></IconButton>
          <Button className="max-md:hidden" size="sm" icon={<Share2 aria-hidden className="h-3.5 w-3.5" />} onClick={p.onShare} disabled={p.loading}>Bagikan</Button>
          <Button className="max-md:hidden" size="sm" variant="primary" icon={<Plus aria-hidden className="h-4 w-4" />} onClick={p.onNew} disabled={p.loading} title="Tambah kegiatan (N)">Kegiatan</Button>
        </>
      )}
    </div>
  );
}

/** Phone navigation: four destinations around the add button, under the thumb. */
function TabBar(p: ShellProps) {
  const items = p.shared ? p.sections : (["dashboard", "journal", "calendar", "reports"] as Section[]);
  const SHORT: Partial<Record<Section, string>> = { journal: "Jurnal", reports: "Laporan" };
  const tab = (s: Section) => {
    const on = s === p.section;
    const Icon = ICON[s];
    return (
      <a
        key={s}
        {...navProps(s, p)}
        aria-current={on ? "page" : undefined}
        className={cx("flex h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-2xs no-underline", on ? "font-medium text-accent-text" : "text-text-3")}
      >
        <Icon aria-hidden className="h-5 w-5" strokeWidth={on ? 2.1 : 1.8} />
        {SHORT[s] || SECTIONS[s].label}
      </a>
    );
  };
  return (
    <nav aria-label="Navigasi cepat" className="jkk-noprint fixed inset-x-0 bottom-0 z-30 flex items-center md:hidden border-t border-sep bg-surface pb-[env(safe-area-inset-bottom,0px)]">
      {items.slice(0, 2).map(tab)}
      {!p.shared && (
        <div className="flex w-16 justify-center">
          <button type="button" aria-label="Tambah kegiatan" onClick={p.onNew} disabled={p.loading} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-accent text-white shadow-pop">
            <Plus aria-hidden className="h-5 w-5" />
          </button>
        </div>
      )}
      {items.slice(2).map(tab)}
    </nav>
  );
}
