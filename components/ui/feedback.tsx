"use client";

import React from "react";
import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { ModalFrame } from "../Motion";
import { Button, IconButton, cx } from "./primitives";

export type ConfirmOptions = {
  title: string;
  body?: ReactNode;
  /** Label of the confirming button — a verb, e.g. "Hapus". */
  action: string;
  cancel?: string;
  danger?: boolean;
};

export function ConfirmDialog({ options: o, isMobile, onAnswer }: { options: ConfirmOptions; isMobile: boolean; onAnswer: (ok: boolean) => void }) {
  return (
    <ModalFrame isMobile={isMobile} label={o.title} width={400} zIndex={80} onRequestClose={() => onAnswer(false)}>
      <div className="px-5 pb-5 pt-6 md:pt-5">
        <h2 className="m-0 text-lg font-semibold tracking-[-0.01em] text-text">{o.title}</h2>
        {o.body && <p className="m-0 mt-1.5 text-sm text-text-2 [overflow-wrap:anywhere]">{o.body}</p>}
        <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
          <Button onClick={() => onAnswer(false)} data-autofocus>{o.cancel || "Batal"}</Button>
          <Button variant={o.danger ? "danger" : "primary"} onClick={() => onAnswer(true)}>{o.action}</Button>
        </div>
      </div>
    </ModalFrame>
  );
}

export type ToastState = {
  msg: string;
  tone: "info" | "success" | "warn" | "error";
  action?: { label: string; run: () => void };
};

const TONE_ICON = { info: Info, success: CircleCheck, warn: TriangleAlert, error: CircleAlert };
const TONE_CLS = { info: "text-text-3", success: "text-ok", warn: "text-warn", error: "text-danger" };

export function Toast({ toast: t, onClose, aboveTabs }: { toast: ToastState; onClose: () => void; aboveTabs: boolean }) {
  const Icon = TONE_ICON[t.tone];
  return (
    <div className="jkk-toast-wrap jkk-noprint" style={aboveTabs ? { bottom: "calc(72px + env(safe-area-inset-bottom, 0px))" } : undefined}>
      <div
        role={t.tone === "error" ? "alert" : undefined}
        className="jkk-toast pointer-events-auto flex max-w-[440px] items-center gap-2.5 rounded-card border border-sep-2 bg-surface py-2 pl-3.5 pr-2 shadow-pop"
      >
        <Icon aria-hidden className={cx("h-[18px] w-[18px] shrink-0", TONE_CLS[t.tone])} />
        <span className="min-w-0 py-1 text-sm text-text">{t.msg}</span>
        {t.action && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-1 !text-accent-text"
            onClick={() => {
              const run = t.action!.run;
              onClose();
              run();
            }}
          >
            {t.action.label}
          </Button>
        )}
        <IconButton size="sm" label="Tutup pemberitahuan" onClick={onClose}><X className="h-4 w-4" /></IconButton>
      </div>
    </div>
  );
}
