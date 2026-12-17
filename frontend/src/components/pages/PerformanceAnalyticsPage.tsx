"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BrainCircuit,
  Eye,
  Flame,
  Info,
  Loader2,
  MessageCircle,
  MessageSquareText,
  MousePointerClick,
  Share2,
  Sparkles,
  ThumbsUp,
  TrendingDown,
  Upload,
  X,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import { ContentFormat, Platform, PublishedContent } from "@/types/marketing";
import { HorizontalBarList, PerformanceTimelineChart } from "@/components/ui/Charts";
import { PlatformBadge, TierBadge } from "@/components/ui/Badges";

const SAMPLE_CSV = `title,platform,format,topic,publishedAt,views,likes,comments,shares,clicks
Zero-Trust MCP Guardrails Walkthrough,LinkedIn,Carousel,Security & Guardrails,2026-12-15,19400,640,78,112,510
Why Generic Launch Threads Stall,X,Thread,Production Architecture,2026-12-13,8200,115,9,14,95
Q4 Enterprise Token Budget Playbook,Newsletter,Deep Dive,Latency & Cost Optimization,2026-12-11,10500,340,36,58,840`;

type SortKey = "publishedAt" | "impressions" | "engagementRate" | "clicks";

function parseCsvOrJson(
  raw: string
): Array<
  Omit<PublishedContent, "id" | "engagementRate" | "performanceTier" | "ingestedToMemory">
> {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        title: String(r.title ?? "Uploaded Post"),
        body: String(r.body ?? r.title ?? "Uploaded metric row"),
        platform: (r.platform as Platform) ?? "LinkedIn",
        format: (r.format as ContentFormat) ?? "Carousel",
        pillar: String(r.topic ?? r.pillar ?? "Production Architecture"),
        publishedAt: String(r.publishedAt ?? new Date().toISOString().slice(0, 10)),
        impressions: Number(r.views ?? r.impressions ?? 0),
        likes: Number(r.likes ?? 0),
        comments: Number(r.comments ?? 0),
        shares: Number(r.shares ?? 0),
        clicks: Number(r.clicks ?? 0),
        keyTakeaway: String(r.keyTakeaway ?? "Uploaded performance metrics row."),
        dataSource: "uploaded" as const,
      };
    });
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());

  return lines.slice(1).map((line) => {
    const cols = line.split(",").map((c) => c.trim());
    const get = (names: string[], fallback = "") => {
      const idx = headers.findIndex((h) => names.includes(h));
      return idx >= 0 ? cols[idx] ?? fallback : fallback;
    };
    const title = get(["title", "name"], "Uploaded Content");
    return {
      title,
      body: get(["body", "copy"], title),
      platform: (get(["platform"], "LinkedIn") as Platform) || "LinkedIn",
      format: (get(["format", "contentformat"], "Carousel") as ContentFormat) || "Carousel",
      pillar: get(["topic", "pillar"], "Production Architecture"),
      publishedAt: get(["publishedat", "date", "publishingdate"], new Date().toISOString().slice(0, 10)),
      impressions: Number(get(["views", "impressions"], "0")) || 0,
      likes: Number(get(["likes"], "0")) || 0,
      comments: Number(get(["comments"], "0")) || 0,
      shares: Number(get(["shares"], "0")) || 0,
      clicks: Number(get(["clicks"], "0")) || 0,
      keyTakeaway: get(["takeaway", "keytakeaway"], "Uploaded CSV performance record."),
      dataSource: "uploaded" as const,
    };
  });
}

export function PerformanceAnalyticsPage() {
  const {
    contents,
    brand,
    gaps,
    analyticsLoading,
    analyticsReport,
    uploadContentBatch,
    analyzePerformanceWithHindsight,
    openChatWithPrompt,
  } = useMarketingMemory();

  const [platformFilter, setPlatformFilter] = useState<Platform | "All">("All");
  const [sourceFilter, setSourceFilter] = useState<"all" | "demo" | "uploaded">("all");
  const [sortBy, setSortBy] = useState<SortKey>("engagementRate");
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [rawUploadText, setRawUploadText] = useState(SAMPLE_CSV);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return contents.filter((c) => {
      const pMatch = platformFilter === "All" || c.platform === platformFilter;
      const src = c.dataSource ?? "demo";
      const sMatch = sourceFilter === "all" || src === sourceFilter;
      return pMatch && sMatch;
    });
  }, [contents, platformFilter, sourceFilter]);

  const demoCount = contents.filter((c) => (c.dataSource ?? "demo") === "demo").length;
  const uploadedCount = contents.filter((c) => c.dataSource === "uploaded").length;

  const totalViews = filtered.reduce((s, c) => s + c.impressions, 0);
  const totalLikes = filtered.reduce((s, c) => s + c.likes, 0);
  const totalComments = filtered.reduce((s, c) => s + c.comments, 0);
  const totalShares = filtered.reduce((s, c) => s + c.shares, 0);
  const totalClicks = filtered.reduce((s, c) => s + c.clicks, 0);
  const avgEng =
    filtered.length > 0
      ? Number((filtered.reduce((s, c) => s + c.engagementRate, 0) / filtered.length).toFixed(2))
      : 0;

  const byPlatform = (["LinkedIn", "Instagram", "X", "Facebook", "Blog", "Newsletter"] as Platform[])
    .map((p) => {
      const list = filtered.filter((c) => c.platform === p);
      const avg =
        list.length > 0
          ? Number((list.reduce((s, c) => s + c.engagementRate, 0) / list.length).toFixed(2))
          : 0;
      return { label: p, value: avg, subtext: `${list.length} posts` };
    })
    .filter((item) => item.subtext !== "0 posts");

  const byPillar = brand.contentPillars.map((pillar) => {
    const list = filtered.filter((c) => c.pillar === pillar);
    const avg =
      list.length > 0
        ? Number((list.reduce((s, c) => s + c.engagementRate, 0) / list.length).toFixed(2))
        : 0;
    return { label: pillar, value: avg, subtext: `${list.length} posts` };
  });

  const formatMap = new Map<string, { total: number; count: number }>();
  filtered.forEach((c) => {
    const cur = formatMap.get(c.format) ?? { total: 0, count: 0 };
    formatMap.set(c.format, { total: cur.total + c.engagementRate, count: cur.count + 1 });
  });
  const byFormat = Array.from(formatMap.entries())
    .map(([label, stat]) => ({
      label,
      value: Number((stat.total / stat.count).toFixed(2)),
      subtext: `${stat.count} posts`,
    }))
    .sort((a, b) => b.value - a.value);

  const sortedPosts = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortBy === "publishedAt") return b.publishedAt.localeCompare(a.publishedAt);
      return Number(b[sortBy]) - Number(a[sortBy]);
    });
  }, [filtered, sortBy]);

  const topPerformers = [...filtered]
    .sort((a, b) => b.engagementRate - a.engagementRate)
    .slice(0, 3);
  const lowPerformers = [...filtered]
    .sort((a, b) => a.engagementRate - b.engagementRate)
    .slice(0, 3);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadStatus(null);
    let parsed: ReturnType<typeof parseCsvOrJson>;
    try {
      parsed = parseCsvOrJson(rawUploadText);
    } catch {
      setUploadStatus("Invalid CSV or JSON syntax. Check column headers and try again.");
      return;
    }
    if (parsed.length === 0) {
      setUploadStatus("No metric rows found in input.");
      return;
    }
    setUploading(true);
    const res = await uploadContentBatch(parsed);
    setUploading(false);
    if (res.ok) {
      setShowUploadModal(false);
      setUploadStatus(null);
    } else {
      setUploadStatus(res.error ?? `Added ${res.addedCount} rows locally.`);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawUploadText(text);
  };

  const handleRunHindsightAnalysis = async () => {
    setAnalysisError(null);
    const res = await analyzePerformanceWithHindsight();
    if (!res.ok) {
      setAnalysisError(res.error ?? "Failed to store patterns or generate recommendations.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Explicit Demo Data Disclosure & Source Breakdown */}
      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-950">
          <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Demo Dataset Notice:</span> Preloaded records ({demoCount}{" "}
            <span className="font-semibold">Demo</span> posts) contain realistic synthetic metrics for demonstration—not real business results.{" "}
            {uploadedCount > 0
              ? `Currently also analyzing ${uploadedCount} Uploaded metric record(s).`
              : "Upload your own CSV/JSON metrics to analyze live campaign results."}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-950"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Metrics (CSV / JSON)
          </button>
          <button
            onClick={() => void handleRunHindsightAnalysis()}
            disabled={analyticsLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-3.5 py-1.5 text-xs font-semibold text-white"
          >
            {analyticsLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BrainCircuit className="h-3.5 w-3.5" />
            )}
            {analyticsLoading
              ? "Retaining & Analyzing..."
              : "Store Patterns & Recommend"}
          </button>
        </div>
      </div>

      {analysisError && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center gap-2 text-xs text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{analysisError}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 className="h-4 w-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-900">Channel & Data Source</span>
          <div className="flex gap-1 ml-2">
            {(["all", "demo", "uploaded"] as const).map((src) => (
              <button
                key={src}
                onClick={() => setSourceFilter(src)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                  sourceFilter === src
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {src === "all" ? "All Data" : src === "demo" ? "Demo Only" : "Uploaded Only"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["All", "LinkedIn", "Instagram", "X", "Facebook", "Blog", "Newsletter"] as const).map(
            (p) => (
              <button
                key={p}
                onClick={() => setPlatformFilter(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  platformFilter === p
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {p}
              </button>
            )
          )}
        </div>
      </div>

      {/* 6 Tracked Metrics KPI Row (Views, Likes, Comments, Shares, Clicks, Engagement Rate) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          { label: "Total Views", value: totalViews.toLocaleString(), icon: Eye, accent: "text-indigo-600 bg-indigo-50" },
          { label: "Likes", value: totalLikes.toLocaleString(), icon: ThumbsUp, accent: "text-sky-600 bg-sky-50" },
          { label: "Comments", value: totalComments.toLocaleString(), icon: MessageCircle, accent: "text-violet-600 bg-violet-50" },
          { label: "Shares", value: totalShares.toLocaleString(), icon: Share2, accent: "text-emerald-600 bg-emerald-50" },
          { label: "Clicks", value: totalClicks.toLocaleString(), icon: MousePointerClick, accent: "text-amber-600 bg-amber-50" },
          { label: "Avg Engagement", value: `${avgEng}%`, icon: Award, accent: "text-rose-600 bg-rose-50" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <div className={`h-7 w-7 rounded-lg flex items-center justify-center ${card.accent}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-2.5 text-xl font-bold text-slate-900 tabular-nums">{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Chronological Views & Engagement Rate Chart + Breakdown Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Views & Engagement Rate by Publishing Date
              </h3>
              <p className="text-xs text-slate-500">
                Chronological view across {filtered.length} tracked pieces
              </p>
            </div>
            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
              {uploadedCount > 0 && sourceFilter !== "demo" ? "Demo + Uploaded" : "Demo Data"}
            </span>
          </div>
          <PerformanceTimelineChart items={filtered} />
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-1">
              Engagement by Content Format
            </h3>
            <p className="text-xs text-slate-500 mb-3">Shows audience format preference</p>
            <HorizontalBarList items={byFormat} valueSuffix="%" colorClass="bg-emerald-500" />
          </div>
          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">
              Engagement by Platform
            </h3>
            <HorizontalBarList items={byPlatform} valueSuffix="%" colorClass="bg-indigo-600" />
          </div>
        </div>
      </div>

      {/* Topic Performance + 6 Diagnostic Insights (Top, Low, Audience Prefs, Topics, Weak Strategies, Gaps) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Engagement by Topic / Pillar
          </h3>
          <p className="text-xs text-slate-500 mb-4">Successful topics vs. under-indexed themes</p>
          <HorizontalBarList items={byPillar} valueSuffix="%" colorClass="bg-violet-600" />
        </div>

        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Top-Performing Content */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
              <Flame className="h-4 w-4" />
              Top-Performing Content
            </div>
            <ul className="space-y-2">
              {topPerformers.map((p) => (
                <li key={p.id} className="rounded-xl bg-emerald-50/50 border border-emerald-200 p-2.5 text-xs">
                  <div className="font-semibold text-slate-900 line-clamp-1">{p.title}</div>
                  <div className="text-[11px] text-emerald-800 mt-0.5">
                    {p.platform} {p.format} • {p.engagementRate}% eng • {p.impressions.toLocaleString()} views
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Low-Performing Content */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-700">
              <TrendingDown className="h-4 w-4" />
              Low-Performing Content
            </div>
            <ul className="space-y-2">
              {lowPerformers.map((p) => (
                <li key={p.id} className="rounded-xl bg-rose-50/50 border border-rose-200 p-2.5 text-xs">
                  <div className="font-semibold text-slate-900 line-clamp-1">{p.title}</div>
                  <div className="text-[11px] text-rose-800 mt-0.5">
                    {p.platform} {p.format} • {p.engagementRate}% eng — {p.keyTakeaway}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Audience Preferences & Successful Topics */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              Audience Preferences & Successful Topics
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {(analyticsReport?.audiencePreferences ?? [
                `Top format: ${byFormat[0]?.label ?? "Carousel"} (${byFormat[0]?.value ?? 0}% avg engagement).`,
                `Strongest topic: ${[...byPillar].sort((a, b) => b.value - a.value)[0]?.label ?? "Latency & Cost Optimization"}.`,
              ]).map((item, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                  {item}
                </li>
              ))}
              {(analyticsReport?.successfulTopics ?? []).map((item, i) => (
                <li key={`t-${i}`} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Weak Strategies & Potential Gaps */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Weak Strategies & Potential Content Gaps
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {(analyticsReport?.weakStrategies ?? [
                "Generic product update announcements underperform metric-backed teardowns.",
              ]).map((item, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
                  {item}
                </li>
              ))}
              {(analyticsReport?.potentialGaps ??
                gaps.map((g) => `${g.pillar}: ${g.daysSinceLastPost}d without a post.`)
              ).map((item, i) => (
                <li key={`g-${i}`} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Performance Recommendations (Hindsight-Grounded or Offline SQLite) */}
      {analyticsReport && (
        <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 border border-indigo-200 p-6 space-y-4">
          {analyticsReport.hindsightWarning && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-950">
              <strong>Hindsight Offline Warning:</strong> {analyticsReport.hindsightWarning}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-950">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                {analyticsReport.hindsightOffline
                  ? "SQLite-Analyzed Recommendations for Future Content (Hindsight Offline)"
                  : "Hindsight Memory-Grounded Recommendations for Future Content"}
              </div>
              <p className="text-xs text-indigo-900/80 mt-0.5">
                {analyticsReport.hindsightOffline
                  ? `Hindsight offline — 0 patterns retained to Hindsight and 0 memories recalled (${analyticsReport.usedProvider} • ${analyticsReport.generatedAt}).`
                  : `Stored ${analyticsReport.patternsRetainedCount} performance pattern doc in Hindsight and recalled ${analyticsReport.retrievedMemories.length} historical memories (${analyticsReport.usedProvider} • ${analyticsReport.generatedAt}).`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {analyticsReport.futureRecommendations.map((rec, i) => (
              <div key={i} className="rounded-xl bg-white border border-indigo-200 p-4 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <PlatformBadge platform={rec.platform} />
                    <span className="text-[11px] font-medium text-slate-500">{rec.format}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{rec.title}</div>
                  <div className="text-xs text-slate-600">{rec.rationale}</div>
                  <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1">
                    {rec.expectedImpact}
                  </div>
                </div>
                <button
                  onClick={() =>
                    openChatWithPrompt(
                      `Draft the ${rec.platform} ${rec.format} recommended by Performance Analytics: "${rec.title}" (${rec.topic})`
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Draft This Content
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Tracked Metrics Table (All 9 Tracked Dimensions) */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Tracked Content Metrics Ledger ({sortedPosts.length})
            </h3>
            <p className="text-xs text-slate-500">
              Tracks Views, Likes, Comments, Shares, Clicks, Engagement Rate, Format, Topic, and Publishing Date.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="engagementRate">Engagement Rate</option>
              <option value="impressions">Views</option>
              <option value="clicks">Clicks</option>
              <option value="publishedAt">Publishing Date</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Content & Topic</th>
                <th className="py-3 px-3">Format</th>
                <th className="py-3 px-3">Published</th>
                <th className="py-3 px-3 text-right">Views</th>
                <th className="py-3 px-3 text-right">Likes</th>
                <th className="py-3 px-3 text-right">Comments</th>
                <th className="py-3 px-3 text-right">Shares</th>
                <th className="py-3 px-3 text-right">Clicks</th>
                <th className="py-3 px-3 text-right">Eng. Rate</th>
                <th className="py-3 px-4">Source / ROI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedPosts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 max-w-xs">
                    <div className="font-semibold text-slate-900 line-clamp-1">{p.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{p.pillar}</div>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <PlatformBadge platform={p.platform} />
                      <span className="text-slate-700">{p.format}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap font-mono text-slate-600">
                    {p.publishedAt}
                  </td>
                  <td className="py-3.5 px-3 text-right tabular-nums font-medium">
                    {p.impressions.toLocaleString()}
                  </td>
                  <td className="py-3.5 px-3 text-right tabular-nums">{p.likes}</td>
                  <td className="py-3.5 px-3 text-right tabular-nums">{p.comments}</td>
                  <td className="py-3.5 px-3 text-right tabular-nums">{p.shares}</td>
                  <td className="py-3.5 px-3 text-right tabular-nums">{p.clicks}</td>
                  <td className="py-3.5 px-3 text-right tabular-nums font-bold text-slate-900">
                    {p.engagementRate}%
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          p.dataSource === "uploaded"
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {p.dataSource === "uploaded" ? "Uploaded" : "Demo"}
                      </span>
                      <TierBadge tier={p.performanceTier} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload CSV / JSON Metrics Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Upload Content Performance Metrics (CSV or JSON)
                </h3>
                <p className="text-xs text-slate-500">
                  Supports <code className="bg-slate-100 px-1 rounded">title, platform, format, topic, publishedAt, views, likes, comments, shares, clicks</code>. Uploaded rows are labeled clearly and retained to Hindsight.
                </p>
              </div>
              <button
                onClick={() => setShowUploadModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="file"
                  accept=".csv,.json,.txt"
                  onChange={(e) => void handleFileChange(e)}
                  className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                />
                <button
                  type="button"
                  onClick={() => setRawUploadText(SAMPLE_CSV)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Load Sample CSV Template
                </button>
              </div>

              <textarea
                rows={7}
                value={rawUploadText}
                onChange={(e) => setRawUploadText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-xs font-mono focus:border-indigo-500 focus:outline-none"
              />

              {uploadStatus && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                  {uploadStatus}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? "Uploading & Retaining..." : "Import Metrics & Retain"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
