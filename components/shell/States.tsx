"use client";

import React from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import type { Section } from "@/lib/nav";
import { Button, Card, EmptyState, Skeleton } from "../ui/primitives";

/** Placeholder with the rough shape of each section, so nothing jumps on load. */
export function SectionSkeleton({ section }: { section: Section }) {
  return (
    <div className="mx-auto w-full max-w-[1200px]" role="status" aria-label="Memuat data">
      <div className="mb-6 flex items-center justify-between gap-4">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      {(section === "dashboard" || section === "reports") && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Card key={i} className="p-5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="mt-4 h-8 w-16" />
                <Skeleton className="mt-3 h-3 w-28" />
              </Card>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-5 md:col-span-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-5 h-[220px] w-full" />
            </Card>
            <Card className="p-5">
              <Skeleton className="h-4 w-28" />
              {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="mt-5 h-6 w-full" />)}
            </Card>
          </div>
        </>
      )}
      {section === "calendar" && <Skeleton className="h-[560px] w-full rounded-card" />}
      {section !== "dashboard" && section !== "reports" && section !== "calendar" && (
        <Card>
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex items-center gap-5 border-b border-sep px-5 py-4 last:border-0">
              <Skeleton className="h-4 w-20 max-md:hidden" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-40 max-md:w-16" />
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState icon={<TriangleAlert />} title="Jurnal gagal dimuat" body={message}>
        <Button variant="primary" icon={<RefreshCw aria-hidden className="h-4 w-4" />} onClick={onRetry}>Coba lagi</Button>
      </EmptyState>
    </div>
  );
}
