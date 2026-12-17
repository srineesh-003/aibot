"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  CalendarPlus,
  CheckCircle2,
  Eye,
  FileText,
  Flame,
  MessageSquareText,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import { PlatformBadge, TierBadge } from "@/components/ui/Badges";
import { HorizontalBarList, LearningProgressChart } from "@/components/ui/Charts";

export function OverviewPage() {
  const {
    contents,
    brand,
    gaps,
    recommendations,
    hindsightHealth,
    learningCurve,
    applyRecommendation,
    openChatWithPrompt,
    setActivePage,
  } = useMarketingMemory();

  const [showAllGaps, setShowAllGaps] = useState(false);
  const [showRecentCovered, setShowRecentCovered] = useState(false);
  const totalImpressions = contents.reduce((sum, c) => sum + c.impressions, 0);
  const avgEngagement =
    contents.length > 0
      ? (contents.reduce((sum, c) => sum + c.engagementRate, 0) / contents.length).toFixed(2)
      : "0.00";
  const bestPost = [...contents].sort((a, b) => b.engagementRate - a.engagementRate)[0];
  const syncedToHindsightCount = contents.filter((c) => c.ingestedToMemory).length;
  const uploadedCount = contents.filter((c) => c.dataSource === "uploaded").length;
  const demoCount = contents.length - uploadedCount;
  const latestCurve =
    learningCurve.length > 0 ? learningCurve[learningCurve.length - 1] : undefined;
  const firstCurve = learningCurve.length > 0 ? learningCurve[0] : undefined;
  const acceptanceGain =
    latestCurve && firstCurve
      ? latestCurve.acceptanceRate - firstCurve.acceptanceRate
      : 0;

  // Topics already covered grouped by pillar
  const pillarCoverage = brand.contentPillars.map((pillar) => {
    const matching = contents.filter((c) => c.pillar === pillar);
    return {
      label: pillar,
      value: matching.length,
      subtext:
        matching.length > 0
          ? `${(matching.reduce((s, m) => s + m.engagementRate, 0) / matching.length).toFixed(1)}% avg eng`
          : "0 posts",
    };
  });

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Content Pieces
            </span>
            <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 tabular-nums">
              {contents.length}
            </span>
            {hindsightHealth.connected ? (
              <span className="text-xs font-medium text-emerald-600">
                {syncedToHindsightCount}/{contents.length} synced to Hindsight
              </span>
            ) : (
              <span className="text-xs font-medium text-amber-600">
                SQLite only (Hindsight Offline)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Across {new Set(contents.map((c) => c.platform)).size} active marketing channels
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Avg Engagement Rate
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 tabular-nums">
              {avgEngagement}%
            </span>
            <span className="text-xs font-medium text-slate-500">
              {uploadedCount} uploaded • {demoCount} demo
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
            <Eye className="h-3.5 w-3.5 text-slate-400" />
            {totalImpressions.toLocaleString()} total impressions (SQLite)
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Memory Learning Progress
            </span>
            <div className="h-8 w-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
              <BrainCircuit className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            {!hindsightHealth.connected ? (
              <>
                <span className="text-2xl font-bold text-rose-600">Offline</span>
                <span className="text-xs font-medium text-slate-500">
                  Hindsight disconnected
                </span>
              </>
            ) : (
              <>
                <span className="text-3xl font-bold text-slate-900 tabular-nums">
                  {latestCurve?.acceptanceRate ?? 0}%
                </span>
                <span className="text-xs font-semibold text-emerald-600">
                  {learningCurve.length > 1
                    ? `${acceptanceGain >= 0 ? "+" : ""}${acceptanceGain}% vs first feedback`
                    : "Awaiting feedback events"}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {hindsightHealth.connected
              ? `Edit distance ${latestCurve?.avgEditDistance ?? 0}% • ${hindsightHealth.totalMemories} Hindsight memories`
              : "0 live Hindsight memories (SQLite state preserved)"}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Content Gaps
            </span>
            <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 tabular-nums">
              {gaps.length}
            </span>
            <span className="text-xs font-medium text-rose-600">
              {gaps.filter((g) => g.severity === "High").length} high-priority
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 truncate">
            Top gap: {gaps[0]?.pillar ?? "None"}
          </p>
        </div>
      </div>

      {/* Best Performing Content + Memory Learning Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Memory Learning Curve */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Hindsight Memory Learning Progress
              </h2>
              <p className="text-xs text-slate-500">
                Tracks how persistent memory improves first-draft approval & reduces manual edits over sessions
              </p>
            </div>
            <button
              onClick={() => setActivePage("memory")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Inspect Memory Bank
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {learningCurve.length >= 1 ? (
            <LearningProgressChart data={learningCurve} />
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600">
              {hindsightHealth.connected
                ? "No feedback sessions recorded yet. Generate content in AI Chat or Social Studio and submit feedback to plot real learning progress."
                : "Hindsight is currently offline. Connect Hindsight and submit feedback to track real memory learning progress."}
            </div>
          )}
        </div>

        {/* Best-Performing Content Spotlight */}
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/30 px-2.5 py-1 text-xs font-semibold text-amber-300">
                <Flame className="h-3.5 w-3.5" />
                Best-Performing Content
              </span>
              {bestPost && <PlatformBadge platform={bestPost.platform} />}
            </div>

            {bestPost ? (
              <>
                <h3 className="text-lg font-semibold leading-snug">{bestPost.title}</h3>
                <p className="mt-2 text-xs text-slate-300 line-clamp-3 leading-relaxed">
                  {bestPost.body}
                </p>

                <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-white/5 border border-white/10 p-3">
                  <div>
                    <div className="text-[11px] text-slate-400">Engagement</div>
                    <div className="text-lg font-bold text-emerald-400 tabular-nums">
                      {bestPost.engagementRate}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Impressions</div>
                    <div className="text-lg font-bold tabular-nums">
                      {(bestPost.impressions / 1000).toFixed(1)}k
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Shares</div>
                    <div className="text-lg font-bold tabular-nums">{bestPost.shares}</div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl bg-indigo-500/15 border border-indigo-400/25 p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                    Hindsight Takeaway
                  </div>
                  <p className="mt-1 text-xs text-slate-200">{bestPost.keyTakeaway}</p>
                </div>
              </>
            ) : null}
          </div>

          <div className="mt-5 flex items-center gap-2">
            <button
              onClick={() =>
                openChatWithPrompt(
                  `Draft a new ${bestPost?.platform ?? "LinkedIn"} ${bestPost?.format ?? "Carousel"} modeled on our top performer "${bestPost?.title ?? ""}"`
                )
              }
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Replicate Winning Pattern
            </button>
            <button
              onClick={() => setActivePage("analytics")}
              className="rounded-xl bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-medium text-white transition-colors"
            >
              Full Analytics
            </button>
          </div>
        </div>
      </div>

      {/* Topics Already Covered + Suggested Content Gaps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Topics Already Covered */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Topics Already Covered
              </h2>
              <p className="text-xs text-slate-500">
                Distribution across your {brand.contentPillars.length} brand pillars
              </p>
            </div>
            <button
              onClick={() => setActivePage("library")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View Library
            </button>
          </div>
          <HorizontalBarList items={pillarCoverage} valueSuffix=" posts" colorClass="bg-indigo-600" />
          <div className="mt-4 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowRecentCovered((v) => !v)}
              className="text-xs font-semibold text-slate-600 hover:text-indigo-600"
            >
              {showRecentCovered ? "Hide recent covered titles ▲" : "Show recent covered titles ▼"}
            </button>
            {showRecentCovered && (
              <ul className="mt-2.5 space-y-2">
                {contents.slice(0, 3).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-700 truncate">{c.title}</span>
                    <TierBadge tier={c.performanceTier} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Suggested Content Gaps */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Suggested Content Gaps
              </h2>
              <p className="text-xs text-slate-500">
                Detected by Hindsight Reflect comparing audience pain points vs. publishing cadence
              </p>
            </div>
            <button
              onClick={() => setActivePage("strategy")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Open Strategy
            </button>
          </div>

          <div className="space-y-3">
            {(showAllGaps ? gaps : gaps.slice(0, 2)).map((gap) => (
              <div
                key={gap.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:border-indigo-200 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        gap.severity === "High"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {gap.severity} Priority
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{gap.pillar}</span>
                  </div>
                  <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    {gap.estimatedEngagementLift}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{gap.description}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70">
                  <div className="flex items-center gap-2 text-xs text-slate-700">
                    <PlatformBadge platform={gap.recommendedPlatform} />
                    <span className="font-medium truncate max-w-sm">
                      Suggested: {gap.suggestedTopic}
                    </span>
                  </div>
                  <button
                    onClick={() =>
                      openChatWithPrompt(
                        `Draft a ${gap.recommendedPlatform} ${gap.recommendedFormat} to close our ${gap.pillar} gap: "${gap.suggestedTopic}"`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition-colors"
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                    Draft in Chat
                  </button>
                </div>
              </div>
            ))}
            {gaps.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAllGaps((v) => !v)}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                {showAllGaps ? "Show fewer gaps ▲" : `Show all ${gaps.length} content gaps ▼`}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* AI-Generated Marketing Recommendations */}
      <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI-Generated Marketing Recommendations
            </h2>
            <p className="text-xs text-slate-500">
              Actionable plays grounded in your brand voice, past ROI, and Hindsight memory citations
            </p>
          </div>
          <span className="text-xs font-medium text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
            {hindsightHealth.connected
              ? `Synced with ${hindsightHealth.totalMemories} Hindsight memories`
              : "Hindsight Offline • SQLite starter state"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {recommendations.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between bg-white hover:shadow-sm transition-shadow"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <PlatformBadge platform={rec.platform} />
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {Math.round(rec.confidence * 100)}% confidence
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 leading-snug">{rec.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{rec.rationale}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                {rec.applied ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Added to Calendar
                  </span>
                ) : (
                  <button
                    onClick={() => applyRecommendation(rec.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    Schedule Play
                  </button>
                )}

                <button
                  onClick={() =>
                    openChatWithPrompt(
                      `Write the ${rec.platform} ${rec.format} for: "${rec.title}"`
                    )
                  }
                  className="text-xs font-semibold text-slate-600 hover:text-indigo-600"
                >
                  Generate →
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
