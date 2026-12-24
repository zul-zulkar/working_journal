"use client";

import React, { forwardRef } from "react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost";
type Size = "sm" | "md";

const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover shadow-card",
  secondary: "bg-surface text-text border border-sep-2 hover:bg-fill shadow-card",
  ghost: "bg-transparent text-text-2 hover:bg-fill hover:text-text",
  danger: "bg-[#c92a29] text-white hover:bg-[#b02322] shadow-card",
  "danger-ghost": "bg-transparent text-danger hover:bg-danger-soft",
};
// 44px touch targets on phones, denser controls with a mouse.
const SIZE: Record<Size, string> = {
  sm: "h-8 px-2.5 text-xs gap-1.5 max-md:h-10 max-md:px-3 max-md:text-sm",
  md: "h-9 px-3.5 text-sm gap-2 max-md:h-11 max-md:px-4 max-md:text-base",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon, className, children, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "inline-flex shrink-0 cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-control font-medium disabled:cursor-default disabled:opacity-50",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
});

/** Square icon-only button. `label` is required: it is the accessible name. */
export const IconButton = forwardRef<
  HTMLButtonElement,
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & { label: string; variant?: Variant; size?: Size }
>(function IconButton({ label, variant = "ghost", size = "md", className, type = "button", title, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title ?? label}
      className={cx(
        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-control disabled:cursor-default disabled:opacity-40",
        VARIANT[variant],
        size === "sm" ? "h-8 w-8 max-md:h-10 max-md:w-10" : "h-9 w-9 max-md:h-11 max-md:w-11",
        className,
      )}
      {...rest}
    />
  );
});

export function Card({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cx("relative rounded-card border border-sep bg-surface shadow-card", className)} {...rest} />;
}

export function CardHeader({ title, note, children, className }: { title: ReactNode; note?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={cx("flex flex-wrap items-center gap-x-3 gap-y-2 px-5 pt-4", className)}>
      <div className="min-w-0 flex-1">
        <h2 className="m-0 text-base font-semibold text-text">{title}</h2>
        {note && <p className="m-0 mt-0.5 text-xs text-text-3">{note}</p>}
      </div>
      {children}
    </header>
  );
}

export function PageHeader({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-60">
        <h1 className="m-0 text-xl font-semibold tracking-[-0.015em] text-text first-letter:uppercase">{title}</h1>
        {note && <p className="m-0 mt-1 text-sm text-text-2">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** Rencana Kinerja swatch. The colour is the user's own pick, stored as data. */
export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cx("inline-block h-2 w-2 shrink-0 rounded-[3px]", className)} style={{ background: color }} />;
}

const TONE = {
  neutral: "bg-fill text-text-2",
  accent: "bg-accent-soft text-accent-text",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
};
export function Badge({ tone = "neutral", className, children }: { tone?: keyof typeof TONE; className?: string; children: ReactNode }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium", TONE[tone], className)}>
      {children}
    </span>
  );
}

export function EmptyState({ icon, title, body, children, compact }: { icon: ReactNode; title: string; body?: ReactNode; children?: ReactNode; compact?: boolean }) {
  return (
    <div className={cx("jkk-in mx-auto flex max-w-sm flex-col items-center px-5 text-center", compact ? "py-8" : "py-16")}>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-card border border-sep bg-surface-2 text-text-3 [&_svg]:h-5 [&_svg]:w-5">{icon}</div>
      <p className="m-0 text-base font-semibold text-text">{title}</p>
      {body && <p className="m-0 mt-1 text-sm text-text-2">{body}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("jkk-skel", className)} />;
}

/** Shared look of text inputs, selects and textareas. */
export const fieldCls =
  "jkk-field w-full rounded-control border border-sep-2 bg-surface text-text text-sm outline-none placeholder:text-text-3 disabled:opacity-50";
export const inputCls = cx(fieldCls, "h-9 px-3 max-md:h-11");

export function Field({
  id, label, required, optional, error, hint, action, children,
}: {
  id: string; label: string; required?: boolean; optional?: boolean; error?: string; hint?: ReactNode; action?: ReactNode; children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex min-h-5 items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-text">
          {label}
          {required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}
          {optional && <span className="ml-1.5 font-normal text-text-3">opsional</span>}
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p id={`${id}-msg`} role="alert" className="jkk-in m-0 mt-1.5 text-xs text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-msg`} className="m-0 mt-1.5 text-xs text-text-3">{hint}</p>
      ) : null}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="jkk-noscale inline-flex cursor-pointer items-center gap-2 text-sm text-text-2 max-md:min-h-9"
    >
      {label}
      <span className={cx("relative h-5 w-[34px] rounded-full transition-colors duration-200", checked ? "bg-accent" : "bg-fill-2 ring-1 ring-inset ring-sep-2")}>
        <span className={cx("absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200", checked && "translate-x-3.5")} />
      </span>
    </button>
  );
}
