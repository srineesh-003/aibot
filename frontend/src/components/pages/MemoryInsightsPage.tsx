"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Database,
  History,
  Loader2,
  MessageSquareHeart,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import {
  HindsightLiveMemoryItem,
  JudgeDemoStepResult,
  RetrievedHindsightMemory,
} from "@/types/marketing";

function hasAnyTag(mem: HindsightLiveMemoryItem, candidates: string[]): boolean {
  const tags = (mem.tags ?? []).map((t) => t.toLowerCase());
  const ctx = (mem.context ?? "").toLowerCase();
  const txt = mem.text.toLowerCase();
  return candidates.some(
    (c) => tags.includes(c) || ctx.includes(c) || txt.includes(c.replace(/_/g, " "))
  );
}

export function MemoryInsightsPage() {
  const {
    hindsightHealth,
    liveMemories,
    liveDirectives,
    memoriesLoading,
    memoriesError,
    recentRetrievals,
    strategies,
    socialGenerations,
    refreshHindsight,
    bootstrapSampleToHindsight,
    bootstrapping,
    runRecallSearch,
    runReflectQuery,
    runJudgeDemoStep,
  } = useMarketingMemory();

  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Interactive 4-Step Judge Demo state
  const [demoBankId, setDemoBankId] = useState(() => `judge-demo-${Date.now().toString().slice(-5)}`);
  const [demoPrompt1, setDemoPrompt1] = useState(
    "Write a LinkedIn post announcing our AI observability update."
  );
  const [demoBrandPrefs, setDemoBrandPrefs] = useState(
    "Brand Voice: Deeply technical, metric-first, zero hype adjectives ('game-changer', 'revolutionary'), zero emojis. Target Audience: VP of AI Engineering & Staff Platform Engineers focused on P99 latency and OpenTelemetry trace debugging."
  );
  const [demoFeedback, setDemoFeedback] = useState(
    "Feedback on previous post: Too generic and salesy. Always open with a concrete latency or cost metric (e.g., 48ms to 1.9ms P99 overhead), use 3 numbered engineering takeaways, and end with a soft repo/spec link CTA."
  );
  const [demoPrompt4, setDemoPrompt4] = useState(
    "Write a new LinkedIn post about reducing multi-agent trace overhead in production."
  );
  const [demoSteps, setDemoSteps] = useState<Partial<Record<1 | 2 | 3 | 4, JudgeDemoStepResult>>>(
    {}
  );
  const [demoRunningStep, setDemoRunningStep] = useState<number | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Relevance Recall & Reflect tools
  const [recallQuery, setRecallQuery] = useState(
    "What brand preferences, winning strategies, and feedback rules are stored?"
  );
  const [recallLoading, setRecallLoading] = useState(false);
  const [recallResults, setRecallResults] = useState<RetrievedHindsightMemory[] | null>(null);

  const [reflectQuery, setReflectQuery] = useState(
    "Summarize how our recommendations should adapt based on stored brand preferences, successful strategies, and feedback."
  );
  const [reflectLoading, setReflectLoading] = useState(false);
  const [reflectOutput, setReflectOutput] = useState<string | null>(null);

  // Real Categorized Counts from Actual Hindsight Data (no hardcoded counts!)
  const brandPreferencesMemories = useMemo(
    () =>
      liveMemories.filter((m) =>
        hasAnyTag(m, [
          "brand_voice",
          "brand_identity",
          "target_audience",
          "user_preferences",
          "calendar_preferences",
        ])
      ),
    [liveMemories]
  );

  const successfulStrategyMemories = useMemo(
    () =>
      liveMemories.filter((m) =>
        hasAnyTag(m, ["strategy_worked", "successful_pattern", "performance_pattern", "strategy"])
      ),
    [liveMemories]
  );

  const topicMemories = useMemo(
    () =>
      liveMemories.filter((m) =>
        hasAnyTag(m, ["topics_keywords", "published_content", "content_gaps", "topic"])
      ),
    [liveMemories]
  );

  const feedbackPatternMemories = useMemo(
    () =>
      liveMemories.filter((m) =>
        hasAnyTag(m, [
          "user_feedback",
          "voice_correction",
          "needs_improvement",
          "excellent",
          "feedback",
        ])
      ),
    [liveMemories]
  );

  const filteredMemories = useMemo(() => {
    if (typeFilter === "all") return liveMemories;
    return liveMemories.filter((m) => (m.type ?? "world") === typeFilter);
  }, [liveMemories, typeFilter]);

  // Real timeline of how recommendations change as Hindsight memory grows
  const recommendationEvolution = useMemo(() => {
    const items: Array<{
      stage: string;
      evidenceCount: number;
      description: string;
      active: boolean;
    }> = [
      {
        stage: "Stage 1: Cold Start Baseline",
        evidenceCount: 0,
        description:
          "0 Hindsight memories — outputs rely on generic copy without brand voice or audience targeting.",
        active: true,
      },
      {
        stage: "Stage 2: Brand & Audience Grounded",
        evidenceCount: brandPreferencesMemories.length + liveDirectives.length,
        description:
          brandPreferencesMemories.length + liveDirectives.length > 0
            ? `${brandPreferencesMemories.length} brand/preference memories & ${liveDirectives.length} directives stored in Hindsight.`
            : "Retain Brand Profile or preferences to unlock voice & ICP calibration.",
        active: brandPreferencesMemories.length + liveDirectives.length > 0,
      },
      {
        stage: "Stage 3: Performance & Topic Memory",
        evidenceCount: successfulStrategyMemories.length + topicMemories.length,
        description:
          successfulStrategyMemories.length + topicMemories.length > 0
            ? `${successfulStrategyMemories.length} strategy outcomes & ${topicMemories.length} content/topic records prevent repetition and prioritize proven formats.`
            : "Log published posts or strategy outcomes so recommendations optimize for ROI.",
        active: successfulStrategyMemories.length + topicMemories.length > 0,
      },
      {
        stage: "Stage 4: Feedback-Adapted Agent",
        evidenceCount: feedbackPatternMemories.length,
        description:
          feedbackPatternMemories.length > 0
            ? `${feedbackPatternMemories.length} feedback patterns actively steering hooks, tone, and structure across ${strategies.length} strategies & ${socialGenerations.length} studio posts.`
            : "Submit feedback in AI Chat or Social Studio to train continuous adaptation.",
        active: feedbackPatternMemories.length > 0,
      },
    ];
    return items;
  }, [
    brandPreferencesMemories.length,
    liveDirectives.length,
    successfulStrategyMemories.length,
    topicMemories.length,
    feedbackPatternMemories.length,
    strategies.length,
    socialGenerations.length,
  ]);

  const executeDemoStep = async (step: 1 | 2 | 3 | 4): Promise<boolean> => {
    setDemoRunningStep(step);
    setDemoError(null);
    const res = await runJudgeDemoStep({
      demoBankId,
      step,
      prompt: step === 1 ? demoPrompt1 : step === 4 ? demoPrompt4 : undefined,
      brandVoiceAndAudience: step === 2 ? demoBrandPrefs : undefined,
      feedback: step === 3 ? demoFeedback : undefined,
    });
    setDemoRunningStep(null);
    if (!res.ok || !res.result) {
      setDemoError(res.error ?? `Step ${step} failed.`);
      return false;
    }
    setDemoSteps((prev) => ({ ...prev, [step]: res.result! }));
    return true;
  };

  const handleRunFullDemo = async () => {
    const freshBank = `judge-demo-${Date.now().toString().slice(-5)}`;
    setDemoBankId(freshBank);
    setDemoSteps({});
    setDemoError(null);

    for (const step of [1, 2, 3, 4] as const) {
      setDemoRunningStep(step);
      const res = await runJudgeDemoStep({
        demoBankId: freshBank,
        step,
        prompt: step === 1 ? demoPrompt1 : step === 4 ? demoPrompt4 : undefined,
        brandVoiceAndAudience: step === 2 ? demoBrandPrefs : undefined,
        feedback: step === 3 ? demoFeedback : undefined,
      });
      if (!res.ok || !res.result) {
        setDemoError(res.error ?? `Step ${step} failed.`);
        setDemoRunningStep(null);
        return;
      }
      setDemoSteps((prev) => ({ ...prev, [step]: res.result! }));
    }
    setDemoRunningStep(null);
  };

  const handleResetDemo = () => {
    setDemoBankId(`judge-demo-${Date.now().toString().slice(-5)}`);
    setDemoSteps({});
    setDemoError(null);
  };

  const handleRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recallQuery.trim()) return;
    setRecallLoading(true);
    const res = await runRecallSearch(recallQuery.trim());
    setRecallLoading(false);
    if (res.ok) setRecallResults(res.memories);
  };

  const handleReflect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reflectQuery.trim()) return;
    setReflectLoading(true);
    const res = await runReflectQuery(reflectQuery.trim());
    setReflectLoading(false);
    if (res.ok) setReflectOutput(res.text ?? "");
  };

  const step1 = demoSteps[1];
  const step4 = demoSteps[4];

  return (
    <div className="space-y-6">
      {/* Live Hindsight Telemetry Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 text-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-indigo-200 mb-3">
              <Database className="h-3.5 w-3.5" />
              Live Hindsight Bank: <span className="font-mono text-white">{hindsightHealth.bankId}</span>
              <span
                className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  hindsightHealth.connected
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-rose-500/20 text-rose-300"
                }`}
              >
                {hindsightHealth.connected ? "Connected" : "Offline"}
              </span>
            </div>
            <h2 className="text-xl font-bold">
              Hindsight Memory Insights — Live Agent Learning Observatory
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-indigo-200 max-w-2xl">
              Every metric below is computed directly from live Hindsight APIs (<code className="bg-white/10 px-1 rounded">listMemories</code>, <code className="bg-white/10 px-1 rounded">listDirectives</code>, <code className="bg-white/10 px-1 rounded">recall</code>, and <code className="bg-white/10 px-1 rounded">reflect</code>)—zero hardcoded memory counts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void refreshHindsight()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${memoriesLoading ? "animate-spin" : ""}`} />
              Refresh Live Counts
            </button>
            {hindsightHealth.connected && (
              <button
                onClick={() => void bootstrapSampleToHindsight()}
                disabled={bootstrapping}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-slate-950"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                {bootstrapping ? "Seeding..." : "Sync Brand & History"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5 Live Hindsight Memory Category KPI Cards (100% Real Counts) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            label: "Useful Memories Stored",
            count: hindsightHealth.connected ? hindsightHealth.totalMemories : 0,
            sub: `${liveDirectives.length} active directives`,
            icon: BrainCircuit,
            color: "text-indigo-600 bg-indigo-50",
          },
          {
            label: "Brand Preferences",
            count: brandPreferencesMemories.length,
            sub: "Voice, tone, ICP & calendar",
            icon: ShieldCheck,
            color: "text-violet-600 bg-violet-50",
          },
          {
            label: "Successful Strategies",
            count: successfulStrategyMemories.length,
            sub: "Proven patterns & wins",
            icon: Award,
            color: "text-emerald-600 bg-emerald-50",
          },
          {
            label: "Content Topics",
            count: topicMemories.length,
            sub: "Covered topics & gaps",
            icon: Tag,
            color: "text-sky-600 bg-sky-50",
          },
          {
            label: "Feedback Patterns",
            count: feedbackPatternMemories.length,
            sub: "Critiques & adaptations",
            icon: MessageSquareHeart,
            color: "text-amber-600 bg-amber-50",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {stat.label}
                </span>
                <div className={`h-7 w-7 rounded-lg flex items-center justify-center ${stat.color}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
                {stat.count}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{stat.sub}</div>
            </div>
          );
        })}
      </div>

      {/* HACKATHON JUDGE DEMO: Interactive 4-Step Before Memory vs After Memory */}
      <div className="rounded-2xl bg-white border-2 border-indigo-200 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 mb-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Live Judge Walkthrough (Isolated Bank:{" "}
              <span className="font-mono">{demoBankId}</span>)
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              “Before Memory vs. After Memory” 4-Interaction Demonstration
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Executes 4 real interactions against Hindsight: Cold Start (0 memories) → Brand Voice &amp; Audience → User Feedback → Memory-Personalized Post.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Fresh Bank
            </button>
            <button
              type="button"
              disabled={demoRunningStep !== null}
              onClick={() => void handleRunFullDemo()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white shadow-xs"
            >
              {demoRunningStep !== null ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {demoRunningStep !== null
                ? `Running Interaction ${demoRunningStep}...`
                : "Run All 4 Interactions Live"}
            </button>
          </div>
        </div>

        {demoError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center gap-2 text-xs text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{demoError}</span>
          </div>
        )}

        {/* 4 Interactive Step Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Interaction 1 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-slate-900 text-white px-2 py-0.5 text-[11px] font-bold">
                  Interaction 1
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {step1 ? `${step1.memoriesCountAtStep} memories` : "Cold Start"}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-900">
                Ask for post (Before Memory)
              </div>
              <textarea
                rows={3}
                value={demoPrompt1}
                onChange={(e) => setDemoPrompt1(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-[11px]"
              />
            </div>
            <button
              type="button"
              disabled={demoRunningStep !== null}
              onClick={() => void executeDemoStep(1)}
              className="w-full rounded-lg bg-white border border-slate-300 hover:border-indigo-400 py-1.5 text-xs font-semibold text-slate-800"
            >
              {demoRunningStep === 1 ? "Generating..." : step1 ? "Re-run Step 1" : "Run Step 1"}
            </button>
          </div>

          {/* Interaction 2 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-indigo-600 text-white px-2 py-0.5 text-[11px] font-bold">
                  Interaction 2
                </span>
                <span className="text-[11px] font-mono text-indigo-700">
                  {demoSteps[2] ? `${demoSteps[2].memoriesCountAtStep} memories` : "Retain Voice"}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-900">
                Teach Brand Voice &amp; Audience
              </div>
              <textarea
                rows={3}
                value={demoBrandPrefs}
                onChange={(e) => setDemoBrandPrefs(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-[11px]"
              />
            </div>
            <button
              type="button"
              disabled={demoRunningStep !== null}
              onClick={() => void executeDemoStep(2)}
              className="w-full rounded-lg bg-white border border-slate-300 hover:border-indigo-400 py-1.5 text-xs font-semibold text-slate-800"
            >
              {demoRunningStep === 2 ? "Retaining..." : demoSteps[2] ? "✓ Retained" : "Run Step 2"}
            </button>
          </div>

          {/* Interaction 3 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-violet-600 text-white px-2 py-0.5 text-[11px] font-bold">
                  Interaction 3
                </span>
                <span className="text-[11px] font-mono text-violet-700">
                  {demoSteps[3] ? `${demoSteps[3].memoriesCountAtStep} memories` : "Retain Feedback"}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-900">
                Give Feedback on Content
              </div>
              <textarea
                rows={3}
                value={demoFeedback}
                onChange={(e) => setDemoFeedback(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-[11px]"
              />
            </div>
            <button
              type="button"
              disabled={demoRunningStep !== null}
              onClick={() => void executeDemoStep(3)}
              className="w-full rounded-lg bg-white border border-slate-300 hover:border-indigo-400 py-1.5 text-xs font-semibold text-slate-800"
            >
              {demoRunningStep === 3 ? "Retaining..." : demoSteps[3] ? "✓ Retained" : "Run Step 3"}
            </button>
          </div>

          {/* Interaction 4 */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-emerald-600 text-white px-2 py-0.5 text-[11px] font-bold">
                  Interaction 4
                </span>
                <span className="text-[11px] font-mono text-emerald-700">
                  {step4 ? `${step4.retrievedMemories?.length ?? 0} recalled` : "Recall + Generate"}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-900">
                Ask for New Post (After Memory)
              </div>
              <textarea
                rows={3}
                value={demoPrompt4}
                onChange={(e) => setDemoPrompt4(e.target.value)}
                className="w-full rounded-lg border border-emerald-300 bg-white p-2 text-[11px]"
              />
            </div>
            <button
              type="button"
              disabled={demoRunningStep !== null}
              onClick={() => void executeDemoStep(4)}
              className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 py-1.5 text-xs font-semibold text-white"
            >
              {demoRunningStep === 4 ? "Recalling & Generating..." : step4 ? "Re-run Step 4" : "Run Step 4"}
            </button>
          </div>
        </div>

        {/* Visual Before vs After Comparison Output */}
        {(step1 || step4) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
                  Before Memory (Interaction 1 — {step1?.memoriesCountAtStep ?? 0} memories)
                </span>
                <span className="text-[10px] font-mono text-rose-600">
                  {step1?.usedProvider ?? ""}
                </span>
              </div>
              <div className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                {step1?.output ?? "Run Interaction 1 to generate the cold-start generic post."}
              </div>
            </div>

            <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50/30 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  After Memory (Interaction 4 — {step4?.retrievedMemories?.length ?? 0} recalled,{" "}
                  {step4?.directivesCountAtStep ?? 0} directives)
                </span>
                <span className="text-[10px] font-mono text-emerald-700">
                  {step4?.usedProvider ?? ""}
                </span>
              </div>
              <div className="text-xs text-slate-900 whitespace-pre-line leading-relaxed">
                {step4?.output ??
                  "Run Interactions 2, 3, and 4 to see the memory-personalized post."}
              </div>
              {step4?.retrievedMemories && step4.retrievedMemories.length > 0 && (
                <div className="pt-2 border-t border-emerald-200 space-y-1">
                  <div className="text-[11px] font-semibold text-emerald-900">
                    Memories Retrieved from Hindsight during Interaction 4:
                  </div>
                  {step4.retrievedMemories.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg bg-white border border-emerald-200 px-2.5 py-1.5 text-[11px] text-slate-700"
                    >
                      <span className="font-semibold uppercase text-emerald-700 mr-1.5">
                        [{m.type}]
                      </span>
                      {m.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Changes in Recommendations Over Time + Recent Memory Retrievals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Visual Recommendation Evolution */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                How Recommendations Evolve With Hindsight Memory
              </h3>
              <p className="text-xs text-slate-500">
                Live progression computed from your current Hindsight bank state
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {recommendationEvolution.map((stage, idx) => (
              <div
                key={stage.stage}
                className={`rounded-xl border p-3.5 transition-colors ${
                  stage.active
                    ? "border-indigo-200 bg-indigo-50/40"
                    : "border-slate-200 bg-slate-50/50 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {stage.active ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <span className="h-4 w-4 rounded-full border border-slate-300 shrink-0" />
                    )}
                    <span className="text-xs font-bold text-slate-900">{stage.stage}</span>
                  </div>
                  <span className="text-[11px] font-mono text-indigo-700">
                    {stage.evidenceCount} items
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 pl-6">{stage.description}</p>
                {idx < recommendationEvolution.length - 1 && (
                  <div className="pl-6 mt-1 text-[10px] text-slate-400 flex items-center gap-1">
                    <ArrowRight className="h-3 w-3" />
                    Next stage unlocked as Hindsight retains more context
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Recent Memory Retrievals Feed */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-cyan-600" />
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Recent Memory Retrievals ({recentRetrievals.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Live log of <code className="bg-slate-100 px-1 rounded">client.recall()</code> calls across all modules
                </p>
              </div>
            </div>
          </div>

          {recentRetrievals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              No memory retrievals executed in this session yet. Run the 4-Step Demo above, ask a question in AI Chat, or generate a Social Post / Strategy to see live Hindsight retrievals here.
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {recentRetrievals.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-indigo-700">{ev.sourceModule}</span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {ev.recalledCount} recalled • {ev.timestamp}
                    </span>
                  </div>
                  <div className="text-slate-700">
                    <span className="font-semibold text-slate-900">Query: </span>
                    {ev.query}
                  </div>
                  {ev.memories.slice(0, 2).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg bg-white border border-slate-200 p-2 text-[11px] text-slate-600 line-clamp-2"
                    >
                      <span className="font-semibold uppercase text-cyan-700 mr-1">
                        [{m.type}]
                      </span>
                      {m.text}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Categorized Remembered Knowledge Explorer */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[
          {
            title: "Brand Preferences Remembered",
            icon: ShieldCheck,
            items: brandPreferencesMemories,
            empty: "No brand preferences stored in Hindsight yet.",
          },
          {
            title: "Successful Marketing Strategies Remembered",
            icon: Award,
            items: successfulStrategyMemories,
            empty: "No successful strategy patterns stored in Hindsight yet.",
          },
          {
            title: "Content Topics Remembered",
            icon: BookOpen,
            items: topicMemories,
            empty: "No published topics or gap memories stored yet.",
          },
          {
            title: "Feedback Patterns Learned",
            icon: MessageSquareHeart,
            items: feedbackPatternMemories,
            empty: "No user feedback patterns retained yet.",
          },
        ].map((bucket) => {
          const Icon = bucket.icon;
          return (
            <div
              key={bucket.title}
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Icon className="h-4 w-4 text-indigo-600" />
                  {bucket.title}
                </div>
                <span className="text-xs font-mono text-indigo-600 font-semibold">
                  {bucket.items.length}
                </span>
              </div>
              {bucket.items.length === 0 ? (
                <div className="text-xs text-slate-400 italic py-2">{bucket.empty}</div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {bucket.items.slice(0, 5).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-700"
                    >
                      {m.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Interactive Recall & Reflect Query Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Search className="h-4 w-4 text-cyan-600" />
            Live Hindsight Recall Query
          </div>
          <form onSubmit={handleRecall} className="flex gap-2">
            <input
              type="text"
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={recallLoading}
              className="rounded-xl bg-cyan-600 hover:bg-cyan-700 px-4 py-2 text-xs font-semibold text-white"
            >
              {recallLoading ? "Searching..." : "Recall"}
            </button>
          </form>
          {recallResults && (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {recallResults.length === 0 ? (
                <div className="text-xs text-slate-500">0 memories matched.</div>
              ) : (
                recallResults.map((r) => (
                  <div key={r.id} className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs">
                    <span className="font-semibold uppercase text-cyan-700 mr-1.5">
                      [{r.type}]
                    </span>
                    {r.text}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BrainCircuit className="h-4 w-4 text-violet-600" />
            Live Hindsight Reflect Synthesis
          </div>
          <form onSubmit={handleReflect} className="flex gap-2">
            <input
              type="text"
              value={reflectQuery}
              onChange={(e) => setReflectQuery(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={reflectLoading}
              className="rounded-xl bg-violet-600 hover:bg-violet-700 px-4 py-2 text-xs font-semibold text-white"
            >
              {reflectLoading ? "Reflecting..." : "Reflect"}
            </button>
          </form>
          {reflectOutput && (
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-3 text-xs text-violet-950 whitespace-pre-line max-h-48 overflow-y-auto">
              {reflectOutput}
            </div>
          )}
        </div>
      </div>

      {/* Full Raw Persisted Hindsight Memory Stream */}
      <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              All Persisted Hindsight Memories ({filteredMemories.length})
            </h3>
            <p className="text-xs text-slate-500">
              Raw units returned by <code className="bg-slate-100 px-1 rounded">client.listMemories()</code>
            </p>
          </div>

          <div className="flex gap-1.5">
            {(["all", "world", "experience", "observation"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                  typeFilter === t
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {memoriesError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-2 text-xs text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{memoriesError}</span>
          </div>
        )}

        {!memoriesError && filteredMemories.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
            {hindsightHealth.connected
              ? "0 memories stored in this Hindsight bank yet. Click 'Sync Brand & History' or run the 4-Step Judge Demo above."
              : "Hindsight is disconnected. Connect your Hindsight server in the top bar to inspect live persisted memories."}
          </div>
        )}

        <div className="space-y-2.5">
          {filteredMemories.map((mem) => (
            <div
              key={mem.id}
              className="rounded-xl border border-slate-200 p-4 hover:border-indigo-200 transition-colors space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-semibold uppercase text-indigo-700">
                    {mem.type ?? "memory"}
                  </span>
                  {mem.context && (
                    <span className="text-xs font-medium text-slate-600">{mem.context}</span>
                  )}
                </div>
                {mem.date && (
                  <span className="text-[11px] font-mono text-slate-400">{mem.date}</span>
                )}
              </div>
              <p className="text-xs text-slate-800 leading-relaxed">{mem.text}</p>
              {mem.tags && mem.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {mem.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded bg-slate-50 border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
