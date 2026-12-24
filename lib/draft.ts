import type { FormState } from "@/components/types";

// Unsaved new activity, kept on this device so a closed tab, a back gesture or a
// phone call never costs the text. One draft at most; edits to existing records
// are not drafted (they would go stale against other devices).
const KEY = "jkk:draft:v1";

export function draftHasContent(f: FormState): boolean {
  return !!(f.title.trim() || f.capaian.trim() || f.uraian?.trim() || f.jumlahCapaian?.trim() || f.evidence.length || f.linkDraft.trim());
}

export function readDraft(): FormState | null {
  try {
    const f = JSON.parse(localStorage.getItem(KEY) || "null") as FormState | null;
    return f && typeof f.title === "string" && Array.isArray(f.evidence) && draftHasContent(f) ? f : null;
  } catch {
    return null;
  }
}

/** Returns whether the draft really is stored (private mode / quota may refuse). */
export function writeDraft(f: FormState): boolean {
  try {
    if (!draftHasContent(f)) {
      localStorage.removeItem(KEY);
      return false;
    }
    localStorage.setItem(KEY, JSON.stringify(f));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
