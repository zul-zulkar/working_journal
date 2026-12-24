"use client";

import React from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton, cx } from "./primitives";

// Parts of a <ModalFrame>. The header must stay a direct child of the frame: on
// phones it doubles as the drag handle.

export function ModalHeader({ title, note, onClose, children }: { title: ReactNode; note?: ReactNode; onClose: () => void; children?: ReactNode }) {
  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-sep py-3 pl-5 pr-3 max-md:pt-5">
      <div className="min-w-0 flex-1">
        <h2 className="m-0 truncate text-md font-semibold tracking-[-0.01em] text-text">{title}</h2>
        {note && <p className="m-0 truncate text-xs text-text-3">{note}</p>}
      </div>
      {children}
      <IconButton label="Tutup" onClick={onClose}><X className="h-[18px] w-[18px]" /></IconButton>
    </header>
  );
}

export function ModalBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5", className)}>{children}</div>;
}

export function ModalFooter({ children }: { children: ReactNode }) {
  return <footer className="flex shrink-0 items-center gap-2 border-t border-sep bg-surface-2 px-5 py-3">{children}</footer>;
}
