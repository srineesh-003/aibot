"use client";

import React from "react";
import { LearningMetricPoint, PublishedContent } from "@/types/marketing";

export function LearningProgressChart({ data }: { data: LearningMetricPoint[] }) {
  if (data.length === 0) return null;

  const width = 560;
  const height = 210;
  const padX = 36;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const toPoint = (idx: number, val: number) => {
    const x = padX + (data.length === 1 ? plotW / 2 : (idx / (data.length - 1)) * plotW);
    const y = padTop + ((100 - val) / 100) * plotH;
    return { x, y };
  };

  const buildPath = (vals: number[]) =>
    vals
      .map((v, i) => {
        const p = toPoint(i, v);
        return `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      })
      .join(" ");

  const accPath = buildPath(data.map((d) => d.acceptanceRate));
  const editPath = buildPath(data.map((d) => d.avgEditDistance));
  const voicePath = buildPath(data.map((d) => d.voiceAlignment));

  const lastAcc = toPoint(data.length - 1, data[data.length - 1].acceptanceRate);
  const firstAcc = toPoint(0, data[0].acceptanceRate);
  const accArea = `${accPath} L ${lastAcc.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${firstAcc.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-4 text-xs mb-3">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
          First-Draft Acceptance (%)
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Brand Voice Alignment (%)
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          Avg User Edit Distance (%)
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-52 overflow-visible">
        <defs>
          <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padTop + ((100 - tick) / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <text
                x={padX - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        <path d={accArea} fill="url(#accGrad)" />
        <path d={accPath} fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinecap="round" />
        <path d={voicePath} fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" />
        <path
          d={editPath}
          fill="none"
          stroke="#f43f5e"
          strokeWidth="2"
          strokeDasharray="5 3"
          strokeLinecap="round"
        />

        {data.map((d, i) => {
          const pAcc = toPoint(i, d.acceptanceRate);
          const pEdit = toPoint(i, d.avgEditDistance);
          const pVoice = toPoint(i, d.voiceAlignment);
          const shortLabel = d.session.split(" (")[0];
          return (
            <g key={d.session}>
              <circle cx={pAcc.x} cy={pAcc.y} r="4" fill="#4f46e5" stroke="#fff" strokeWidth="1.5" />
              <circle cx={pVoice.x} cy={pVoice.y} r="3.5" fill="#10b981" stroke="#fff" strokeWidth="1.5" />
              <circle cx={pEdit.x} cy={pEdit.y} r="3.5" fill="#f43f5e" stroke="#fff" strokeWidth="1.5" />
              <text
                x={pAcc.x}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-medium"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function HorizontalBarList({
  items,
  valueSuffix = "%",
  colorClass = "bg-indigo-600",
}: {
  items: { label: string; value: number; subtext?: string }[];
  valueSuffix?: string;
  colorClass?: string;
}) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700 truncate pr-2">{item.label}</span>
            <span className="font-semibold text-slate-900 tabular-nums shrink-0">
              {item.value}
              {valueSuffix}
              {item.subtext && (
                <span className="ml-1.5 font-normal text-slate-400">({item.subtext})</span>
              )}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
              style={{ width: `${Math.min(100, (item.value / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PerformanceTimelineChart({ items }: { items: PublishedContent[] }) {
  const sorted = [...items].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
  if (sorted.length === 0) return null;

  const width = 640;
  const height = 220;
  const padX = 42;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const maxEng = Math.max(...sorted.map((i) => i.engagementRate), 8);
  const maxViews = Math.max(...sorted.map((i) => i.impressions), 1000);

  const toX = (idx: number) =>
    padX + (sorted.length === 1 ? plotW / 2 : (idx / (sorted.length - 1)) * plotW);
  const toEngY = (eng: number) => padTop + (1 - eng / maxEng) * plotH;
  const toViewsH = (views: number) => (views / maxViews) * (plotH * 0.85);

  const engPath = sorted
    .map((item, idx) => `${idx === 0 ? "M" : "L"} ${toX(idx).toFixed(1)} ${toEngY(item.engagementRate).toFixed(1)}`)
    .join(" ");

  const barW = Math.min(28, Math.max(10, plotW / Math.max(sorted.length * 2.2, 4)));

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-4 text-xs mb-3">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="h-2.5 w-2.5 rounded-sm bg-indigo-200 border border-indigo-300" />
          Views (Impressions)
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          Engagement Rate (%)
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padTop + (1 - ratio) * plotH;
          const label = (maxEng * ratio).toFixed(1);
          return (
            <g key={ratio}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={padX - 8} y={y + 3} textAnchor="end" className="fill-slate-400 text-[10px]">
                {label}%
              </text>
            </g>
          );
        })}

        {sorted.map((item, idx) => {
          const x = toX(idx);
          const bh = toViewsH(item.impressions);
          const by = padTop + plotH - bh;
          return (
            <g key={item.id}>
              <rect
                x={x - barW / 2}
                y={by}
                width={barW}
                height={bh}
                rx={4}
                fill={item.dataSource === "uploaded" ? "#a5b4fc" : "#e0e7ff"}
                stroke={item.dataSource === "uploaded" ? "#4f46e5" : "#c7d2fe"}
              />
              <text
                x={x}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[9px] font-medium"
              >
                {item.publishedAt.slice(5)}
              </text>
            </g>
          );
        })}

        <path d={engPath} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" />

        {sorted.map((item, idx) => {
          const x = toX(idx);
          const y = toEngY(item.engagementRate);
          return (
            <circle
              key={`${item.id}-pt`}
              cx={x}
              cy={y}
              r="4"
              fill={item.performanceTier === "High" ? "#059669" : item.performanceTier === "Low" ? "#e11d48" : "#f59e0b"}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>
    </div>
  );
}
