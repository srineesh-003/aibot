"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  BrainCircuit,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Layers,
  Loader2,
  MessageSquareText,
  Repeat2,
  Sparkles,
  Tag,
  Target,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  Users,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import { Platform } from "@/types/marketing";
import { PlatformBadge } from "@/components/ui/Badges";

const PLATFORMS: Platform[] = ["LinkedIn", "X", "Blog", "Newsletter"];

export function ContentStrategyPage() {
  const {
    brand,
    strategies,
    gaps,
    strategyLoading,
    generateStrategy,
    logStrategyOutcome,
    addPlayToCalendar,
    openChatWithPrompt,
  } = useMarketingMemory();

  const [goal, setGoal] = useState(
    "Drive enterprise pilot signups via technical proof & security authority"
  );
  const [weeks, setWeeks] = useState(4);
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>([
    "LinkedIn",
    "X",
    "Newsletter",
  ]);
  const [activeStrategyId, setActiveStrategyId] = useState(strategies[0]?.id ?? "");
  const [showStepsTrace, setShowStepsTrace] = useState(true);

  // Strategy outcome logger (worked vs did not work)
  const [outcomeTitle, setOutcomeTitle] = useState("");
  const [outcomeWorked, setOutcomeWorked] = useState(true);
  const [outcomePlatform, setOutcomePlatform] = useState<Platform>("LinkedIn");
  const [outcomePillar, setOutcomePillar] = useState(
    brand.contentPillars[0] ?? "Agent Reliability & Eval"
  );
  const [outcomeNotes, setOutcomeNotes] = useState("");
  const [outcomeStatus, setOutcomeStatus] = useState<string | null>(null);

  const activeStrategy =
    strategies.find((s) => s.id === activeStrategyId) ?? strategies[0];

  const togglePlatform = (p: Platform) => {
    setSelectedPlatforms((prev) =>
      prev.includes(p) ? prev.filter((item) => item !== p) : [...prev, p]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim()) return;
    const created = await generateStrategy(goal.trim(), weeks, selectedPlatforms);
    if (created) {
      setActiveStrategyId(created.id);
    }
  };

  const handleLogOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomeTitle.trim() || !outcomeNotes.trim()) return;
    setOutcomeStatus("Retaining to Hindsight...");
    const res = await logStrategyOutcome({
      title: outcomeTitle.trim(),
      worked: outcomeWorked,
      platform: outcomePlatform,
      pillar: outcomePillar,
      notes: outcomeNotes.trim(),
    });
    if (res.ok) {
      setOutcomeTitle("");
      setOutcomeNotes("");
      setOutcomeStatus("Retained outcome to Hindsight!");
      setTimeout(() => setOutcomeStatus(null), 3000);
    } else {
      setOutcomeStatus(res.error ?? "Failed to retain outcome.");
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Content Strategy Agent Runner */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                AI Content Strategy Agent (10-Step Hindsight Workflow)
              </h2>
              <p className="text-xs text-slate-500">
                Analyzes company profile, Hindsight memories, covered topics, content gaps, and brand voice to generate non-repetitive strategy plays and retain new learnings.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
          <div className="lg:col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Campaign Objective / Business Goal
            </label>
            <input
              type="text"
              required
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Launch v2.5 observability benchmarks and grow enterprise leads"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Timeframe</label>
            <select
              value={weeks}
              onChange={(e) => setWeeks(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-indigo-500 focus:outline-none"
            >
              <option value={2}>2 Weeks</option>
              <option value={4}>4 Weeks</option>
              <option value={6}>6 Weeks</option>
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Target Channels
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => {
                const active = selectedPlatforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={strategyLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors"
          >
            {strategyLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {strategyLoading
              ? "Running 10-Step Strategy Agent..."
              : "Run AI Content Strategy Agent"}
          </button>
        </div>
      </form>

      {/* Main Strategy Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar: Saved Strategies, Outcome Logger, Gaps */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">Generated Strategies</h3>
            <div className="space-y-2">
              {strategies.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setActiveStrategyId(s.id)}
                  className={`w-full text-left rounded-xl border p-3 transition-all ${
                    activeStrategy?.id === s.id
                      ? "border-indigo-500 bg-indigo-50/70"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 line-clamp-2">{s.goal}</div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {s.timeframeWeeks} weeks • {s.plays.length} ideas
                    </span>
                    <span>{s.createdAt}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Explicit Strategy Outcome Logger */}
          <form
            onSubmit={handleLogOutcome}
            className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">Retain Strategy Outcome</h3>
            </div>
            <p className="text-xs text-slate-500">
              Record strategies that worked or failed so future Strategy Agent runs learn and adapt.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOutcomeWorked(true)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                  outcomeWorked
                    ? "bg-emerald-50 border-emerald-400 text-emerald-700"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                Worked
              </button>
              <button
                type="button"
                onClick={() => setOutcomeWorked(false)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                  !outcomeWorked
                    ? "bg-rose-50 border-rose-400 text-rose-700"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                Didn&apos;t Work
              </button>
            </div>

            <input
              type="text"
              required
              value={outcomeTitle}
              onChange={(e) => setOutcomeTitle(e.target.value)}
              placeholder="Strategy name (e.g., Gated PDF lead magnet)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={outcomePlatform}
                onChange={(e) => setOutcomePlatform(e.target.value as Platform)}
                className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={outcomePillar}
                onChange={(e) => setOutcomePillar(e.target.value)}
                className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                {brand.contentPillars.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={2}
              required
              value={outcomeNotes}
              onChange={(e) => setOutcomeNotes(e.target.value)}
              placeholder="Why it worked or failed (metrics, buyer reaction)..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            {outcomeStatus && (
              <div className="text-xs font-medium text-indigo-700">{outcomeStatus}</div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 py-2 text-xs font-semibold text-white"
            >
              Retain Outcome to Hindsight
            </button>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-slate-900">Baseline Gap Signals</h3>
            </div>
            <div className="space-y-2.5">
              {gaps.map((g) => (
                <div key={g.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span>{g.pillar}</span>
                    <span className="text-rose-600">{g.daysSinceLastPost}d silent</span>
                  </div>
                  <p className="mt-1 text-slate-600 leading-relaxed">{g.evidence}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Main Panel: Strategy Report, Trace, Covered vs Gaps, & 8-Field Content Ideas */}
        <div className="lg:col-span-8 space-y-5">
          {activeStrategy && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-6">
              {/* Executive Header */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                      Strategy Plan • {activeStrategy.timeframeWeeks} Weeks
                    </span>
                    {activeStrategy.memoryMaturity && (
                      <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800">
                        Memory Depth: {activeStrategy.memoryMaturity.level} (
                        {activeStrategy.memoryMaturity.recalledCount} recalled)
                      </span>
                    )}
                    {activeStrategy.usedProvider && (
                      <span className="text-[11px] font-mono text-slate-400">
                        via {activeStrategy.usedProvider}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    {activeStrategy.targetPlatforms.map((p) => (
                      <PlatformBadge key={p} platform={p} />
                    ))}
                  </div>
                </div>
                <h3 className="mt-1.5 text-lg font-bold text-slate-900">{activeStrategy.goal}</h3>
                {activeStrategy.hindsightWarning && (
                  <div className="mt-2 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-950">
                    <strong>Hindsight Offline Warning:</strong> {activeStrategy.hindsightWarning}
                  </div>
                )}
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {activeStrategy.summary}
                </p>
                {activeStrategy.memoryMaturity && (
                  <p className="mt-2 text-xs text-violet-800 bg-violet-50/70 border border-violet-200 rounded-lg px-3 py-2">
                    {activeStrategy.memoryMaturity.note}
                  </p>
                )}
              </div>

              {/* 10-Step Agent Execution Trace */}
              {activeStrategy.agentSteps && activeStrategy.agentSteps.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Agent Workflow Execution Trace (10 Steps)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowStepsTrace((v) => !v)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      {showStepsTrace ? "Hide Trace" : "Show Trace"}
                    </button>
                  </div>
                  {showStepsTrace && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeStrategy.agentSteps.map((st) => (
                        <div
                          key={st.step}
                          className="rounded-lg bg-white border border-slate-200 p-2.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                              {st.step}
                            </span>
                            {st.name}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-600">{st.summary}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Topics Covered vs Content Gaps */}
              {(activeStrategy.topicsAlreadyCovered || activeStrategy.identifiedContentGaps) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="text-xs font-semibold text-slate-900">
                      Topics Already Covered (Non-Repetition Guardrail)
                    </div>
                    <ul className="space-y-1">
                      {(activeStrategy.topicsAlreadyCovered ?? []).map((t, i) => (
                        <li key={i} className="text-xs text-slate-600 flex items-start gap-1.5">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" />
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                    <div className="text-xs font-semibold text-amber-950">
                      Identified Content Gaps Targeted
                    </div>
                    <ul className="space-y-1">
                      {(activeStrategy.identifiedContentGaps ?? []).map((g, i) => (
                        <li key={i} className="text-xs text-amber-900 flex items-start gap-1.5">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                          {g}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Hindsight Memories or SQLite Context Grounding Strategy */}
              <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900 mb-2">
                  <BrainCircuit className="h-4 w-4 text-indigo-600" />
                  {activeStrategy.hindsightOffline
                    ? "Hindsight Memories Used: 0 (Hindsight Offline — SQLite Brand Context Only)"
                    : "Hindsight Memories Grounding This Strategy"}
                </div>
                {activeStrategy.memoriesUsed.length > 0 ? (
                  <ul className="space-y-1">
                    {activeStrategy.memoriesUsed.map((m, idx) => (
                      <li key={idx} className="text-xs text-indigo-900/90 flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                        {m}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-amber-900">
                    0 Hindsight memories were retrieved. Strategy relies on your SQLite brand profile, audience segments, and content gap analysis.
                  </p>
                )}
              </div>

              {/* Personalized Content Ideas (All 8 Required Fields) */}
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-slate-900">
                  Personalized Content Ideas ({activeStrategy.plays.length})
                </h4>

                {activeStrategy.plays.map((play) => (
                  <div
                    key={play.id}
                    className="rounded-2xl border border-slate-200 p-5 hover:border-indigo-300 transition-colors space-y-4 bg-white"
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-900 text-white px-2 py-0.5 text-[11px] font-semibold">
                          Week {play.week}
                        </span>
                        <PlatformBadge platform={play.platform} />
                        <span className="text-xs font-medium text-slate-600">
                          {play.pillar}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {play.addedToCalendar ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Scheduled
                          </span>
                        ) : (
                          <button
                            onClick={() => addPlayToCalendar(activeStrategy.id, play.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            Push to Calendar
                          </button>
                        )}
                        <button
                          onClick={() =>
                            openChatWithPrompt(
                              `Draft the Week ${play.week} ${play.contentFormat}: "${play.contentIdea}". Target audience: ${play.targetAudience}. Hook angle: "${play.hookIdea}". Keywords: ${play.suggestedKeywords.join(", ")}.`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-700"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" />
                          Draft in Chat
                        </button>
                      </div>
                    </div>

                    {/* 1. Content Idea + Hook */}
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                        Content Idea
                      </div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">
                        {play.contentIdea || play.topic}
                      </div>
                      <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">Opening Hook: </span>
                        “{play.hookIdea}”
                      </div>
                    </div>

                    {/* Strategic Repurposing Notice (only when topic relates to prior post) */}
                    {play.repetitionJustification && (
                      <div className="rounded-lg bg-cyan-50 border border-cyan-200 px-3 py-2 flex items-start gap-2 text-xs text-cyan-900">
                        <Repeat2 className="h-4 w-4 text-cyan-700 shrink-0 mt-0.5" />
                        <span>
                          <span className="font-semibold">Repetition Justified: </span>
                          {play.repetitionJustification}
                        </span>
                      </div>
                    )}

                    {/* 2-6 Structured Attributes Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                          <Users className="h-3.5 w-3.5 text-indigo-600" />
                          Target Audience
                        </div>
                        <div className="text-slate-800">{play.targetAudience}</div>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                          <Target className="h-3.5 w-3.5 text-indigo-600" />
                          Marketing Objective
                        </div>
                        <div className="text-slate-800">{play.marketingObjective}</div>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                          <Layers className="h-3.5 w-3.5 text-indigo-600" />
                          Content Format
                        </div>
                        <div className="text-slate-800">{play.contentFormat}</div>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                          Brand Voice
                        </div>
                        <div className="text-slate-800">{play.brandVoice}</div>
                      </div>
                    </div>

                    {/* Suggested Keywords */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-600 mr-1">
                        <Tag className="h-3.5 w-3.5 text-slate-400" />
                        Suggested Keywords:
                      </span>
                      {(play.suggestedKeywords ?? []).map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-medium text-indigo-800"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>

                    {/* 7 & 8: Reason for Recommendation + Expected Business Value */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 p-3 text-xs">
                        <div className="font-semibold text-indigo-900 mb-1">
                          Reason for Recommendation
                        </div>
                        <div className="text-indigo-950 leading-relaxed">
                          {play.reasonForRecommendation || play.rationale}
                        </div>
                      </div>

                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs">
                        <div className="flex items-center gap-1.5 font-semibold text-emerald-900 mb-1">
                          <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                          Expected Business Value
                        </div>
                        <div className="text-emerald-950 leading-relaxed">
                          {play.expectedBusinessValue}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
