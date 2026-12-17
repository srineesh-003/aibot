"use client";

import React from "react";
import { CalendarStatus, MemoryOpType, PerformanceTier, Platform } from "@/types/marketing";

export function PlatformBadge({ platform }: { platform: Platform }) {
  const styles: Record<Platform, string> = {
    LinkedIn: "bg-sky-50 text-sky-700 border-sky-200",
    Instagram: "bg-pink-50 text-pink-700 border-pink-200",
    X: "bg-slate-100 text-slate-800 border-slate-300",
    Facebook: "bg-blue-50 text-blue-700 border-blue-200",
    Blog: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Newsletter: "bg-amber-50 text-amber-700 border-amber-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${styles[platform]}`}
    >
      {platform}
    </span>
  );
}

export function TierBadge({ tier }: { tier: PerformanceTier }) {
  const styles: Record<PerformanceTier, string> = {
    High: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Medium: "bg-amber-50 text-amber-700 border-amber-200",
    Low: "bg-rose-50 text-rose-700 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${styles[tier]}`}
    >
      {tier} ROI
    </span>
  );
}

export function StatusBadge({ status }: { status: CalendarStatus }) {
  const styles: Record<CalendarStatus, string> = {
    Planned: "bg-slate-100 text-slate-700 border-slate-200",
    Drafted: "bg-indigo-50 text-indigo-700 border-indigo-200",
    Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Published: "bg-violet-50 text-violet-700 border-violet-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function MemoryOpBadge({ op }: { op: MemoryOpType }) {
  const styles: Record<MemoryOpType, string> = {
    Retain: "bg-indigo-50 text-indigo-700 border-indigo-200",
    Recall: "bg-cyan-50 text-cyan-700 border-cyan-200",
    Reflect: "bg-violet-50 text-violet-700 border-violet-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide border ${styles[op]}`}
    >
      {op}
    </span>
  );
}
