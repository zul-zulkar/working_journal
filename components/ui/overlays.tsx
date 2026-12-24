"use client";

import React from "react";
import type { ReactNode } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Pop from "@radix-ui/react-popover";
import { Check } from "lucide-react";
import { cx } from "./primitives";

// Thin wrappers over Radix, which supplies the keyboard / focus / collision
// behaviour. Content is portalled to <body>; theme tokens live on <html>.

const PANEL = "jkk-pop z-[90] rounded-card border border-sep-2 bg-surface text-text shadow-pop outline-none";

export function DropdownMenu({ trigger, children, align = "end", side, width = 200 }: {
  trigger: ReactNode; children: ReactNode; align?: "start" | "end"; side?: "top" | "bottom"; width?: number;
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>{trigger}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align={align}
          side={side}
          sideOffset={6}
          collisionPadding={8}
          style={{ minWidth: width }}
          className={cx(PANEL, "p-1")}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function MenuItem({ icon, children, onSelect, danger, disabled, checked }: {
  icon?: ReactNode; children: ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean; checked?: boolean;
}) {
  return (
    <Menu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cx(
        "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none data-[disabled]:cursor-default data-[highlighted]:bg-fill data-[disabled]:opacity-45 max-md:py-2.5 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
        danger ? "text-danger data-[highlighted]:bg-danger-soft" : "text-text [&_svg]:text-text-3",
      )}
    >
      {icon}
      <span className="flex-1">{children}</span>
      {checked && <Check aria-hidden />}
    </Menu.Item>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <Menu.Label className="px-2.5 pb-1 pt-1.5 text-xs text-text-3">{children}</Menu.Label>;
}
export function MenuSeparator() {
  return <Menu.Separator className="mx-1 my-1 h-px bg-sep" />;
}

export function Popover({ trigger, children, open, onOpenChange, align = "start", className }: {
  trigger: ReactNode; children: ReactNode; open: boolean; onOpenChange: (v: boolean) => void; align?: "start" | "end"; className?: string;
}) {
  return (
    <Pop.Root open={open} onOpenChange={onOpenChange}>
      <Pop.Trigger asChild>{trigger}</Pop.Trigger>
      <Pop.Portal>
        <Pop.Content align={align} sideOffset={6} collisionPadding={8} className={cx(PANEL, className)}>
          {children}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  );
}
