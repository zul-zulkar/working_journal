import type { ReactNode } from "react";
import JurnalApp from "@/components/JurnalApp";

// The owner's app is one client component that stays mounted across sections, so
// its data, unsaved edits and sync loop survive navigation. The pages below only
// give each section a real URL and title; the UI is picked from the pathname.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <JurnalApp />
      {children}
    </>
  );
}
