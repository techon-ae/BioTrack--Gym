import React from "react";
import { Skeleton } from "@biometric/ui";

/** Whole-app placeholder shown while the dashboard code loads: sidebar, top bar, stat tiles and a table. */
export const PageSkeleton: React.FC = () => (
  <div className="flex h-dvh overflow-hidden bg-gradient-to-br from-[#e6e9ee] via-[#dfe3e8] to-[#d3d8e0]">
    <aside className="hidden w-60 shrink-0 flex-col gap-3 p-4 md:flex">
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-4 w-28" />
      </div>
      <Skeleton className="h-14 w-full rounded-2xl" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-8 w-full rounded-full" />
      ))}
    </aside>
    <div className="min-w-0 flex-1 p-3 lg:p-4">
      <div className="flex h-full flex-col gap-6 overflow-hidden rounded-[32px] border border-white/70 bg-panel p-8 shadow-float">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-10 w-72 rounded-full" />
        </div>
        <div className="flex items-center gap-4">
          <Skeleton className="h-14 w-14 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-3 w-80" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-3xl" />
          ))}
        </div>
        <Skeleton className="min-h-0 flex-1 rounded-3xl" />
      </div>
    </div>
  </div>
);
