// Sections of the owner's app. Each has a real URL (app/(app)/*/page.tsx) so it
// can be bookmarked and reloaded; switching between them is client-side only.
export type Section = "dashboard" | "journal" | "calendar" | "reports" | "plans" | "links" | "settings";

export const SECTIONS: Record<Section, { path: string; label: string; group: "main" | "manage" }> = {
  dashboard: { path: "/", label: "Dashboard", group: "main" },
  journal: { path: "/jurnal", label: "Jurnal Kegiatan", group: "main" },
  calendar: { path: "/kalender", label: "Kalender", group: "main" },
  reports: { path: "/laporan", label: "Laporan & Analitik", group: "main" },
  plans: { path: "/rencana-kinerja", label: "Rencana Kinerja", group: "manage" },
  links: { path: "/tautan", label: "Tautan Bagikan", group: "manage" },
  settings: { path: "/pengaturan", label: "Pengaturan", group: "manage" },
};

export function sectionFromPath(pathname: string | null): Section {
  const hit = (Object.keys(SECTIONS) as Section[]).find((k) => SECTIONS[k].path === pathname);
  return hit || "dashboard";
}
