"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  CalendarPlus,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Info,
  Loader2,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsUp,
  Wrench,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import {
  SocialFeedbackRating,
  SocialGenerationResult,
  SocialGenerationTarget,
} from "@/types/marketing";
import { PlatformBadge } from "@/components/ui/Badges";

const TARGETS: {
  id: SocialGenerationTarget;
  label: string;
  hint: string;
}[] = [
  { id: "LinkedIn Post", label: "LinkedIn Post", hint: "Metric hook + scannable B2B takeaways" },
  { id: "Instagram Caption", label: "Instagram Caption", hint: "Visual hook + story + hashtags" },
  { id: "X Post", label: "X Post", hint: "Punchy engineering insight / micro-thread" },
  { id: "Facebook Post", label: "Facebook Post", hint: "Community framing + discussion CTA" },
  { id: "Marketing Campaign Ideas", label: "Campaign Ideas", hint: "3 multi-channel campaign concepts" },
];

export function SocialStudioPage() {
  const {
    brand,
    socialGenerations,
    socialLoading,
    generateSocialContent,
    submitSocialFeedback,
    addCalendarItem,
    hindsightHealth,
  } = useMarketingMemory();

  const [target, setTarget] = useState<SocialGenerationTarget>("LinkedIn Post");
  const [topic, setTopic] = useState(
    "Zero-trust tool permissions and inline PII redaction for production AI agents"
  );
  const [targetAudience, setTargetAudience] = useState(
    brand.audienceSegments[0]?.name ?? "VP / Head of AI Engineering"
  );
  const [objective, setObjective] = useState(
    "Earn enterprise engineering trust and drive architecture spec clicks"
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [scheduledIds, setScheduledIds] = useState<Record<string, boolean>>({});
  const [genError, setGenError] = useState<string | null>(null);

  const activeResult: SocialGenerationResult | undefined =
    socialGenerations.find((g) => g.id === activeId) ?? socialGenerations[0];

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || socialLoading) return;
    setGenError(null);
    const res = await generateSocialContent({
      target,
      topic: topic.trim(),
      targetAudience: targetAudience.trim(),
      objective: objective.trim(),
    });
    if (res.ok && res.generation) {
      setActiveId(res.generation.id);
      setFeedbackNote("");
    } else {
      setGenError(res.error ?? "Failed to generate social media content.");
    }
  };

  const handleFeedback = async (rating: SocialFeedbackRating) => {
    if (!activeResult || submittingFeedback) return;
    setSubmittingFeedback(true);
    await submitSocialFeedback({
      generationId: activeResult.id,
      rating,
      note: feedbackNote.trim() || undefined,
    });
    setSubmittingFeedback(false);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      {/* Social Content Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Social Media Content Generation Studio
              </h2>
              <p className="text-xs text-slate-500">
                Retrieves brand tone, target audience, past posts, winning messaging patterns, and feedback from Hindsight before writing—then compares against a generic AI baseline.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
            Bank: {hindsightHealth.bankId}
          </span>
        </div>

        {/* Target Channel Pills */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-2">
            Select Content Type
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {TARGETS.map((t) => {
              const active = target === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTarget(t.id)}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    active
                      ? "border-indigo-600 bg-indigo-50/70 shadow-2xs"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <div
                    className={`text-xs font-semibold ${
                      active ? "text-indigo-900" : "text-slate-900"
                    }`}
                  >
                    {t.label}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{t.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Topic / Product Angle
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="What do you want to post or campaign about?"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Target Audience
            </label>
            <select
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-indigo-500 focus:outline-none"
            >
              {brand.audienceSegments.map((seg) => (
                <option key={seg.id} value={seg.name}>
                  {seg.name}
                </option>
              ))}
              <option value="Enterprise CISO & Security Teams">
                Enterprise CISO & Security Teams
              </option>
              <option value="AI Startup Founders & CTOs">AI Startup Founders & CTOs</option>
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Marketing Objective / CTA
            </label>
            <input
              type="text"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="e.g., Drive repo stars, demo requests, or shares"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {genError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center gap-2 text-xs text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{genError}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={socialLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors"
          >
            {socialLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {socialLoading
              ? "Recalling Hindsight & Generating Comparison..."
              : `Generate ${target}`}
          </button>
        </div>
      </form>

      {/* Active Result: Side-by-Side Comparison + Feedback + Retrieved Memories */}
      {activeResult ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Main Comparison & Feedback Column */}
          <div className="xl:col-span-8 space-y-5">
            {activeResult.hindsightWarning ? (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Hindsight Offline Warning:</strong> {activeResult.hindsightWarning}
                </span>
              </div>
            ) : activeResult.missingMemories ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Hindsight returned 0 prior memories for this query yet. Rate this output or save your Brand Profile so future generations personalize even more deeply.
                </span>
              </div>
            ) : null}

            {/* Side-by-side Generic vs Memory-Personalized */}
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Columns2 className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-base font-semibold text-slate-900">
                    Generic AI vs. Hindsight Memory-Personalized
                  </h3>
                  <PlatformBadge platform={activeResult.platform} />
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {activeResult.usedProvider} • {activeResult.createdAt}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Generic AI Baseline */}
                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                        Generic AI Post (No Memory)
                      </span>
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        Stateless
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                      {activeResult.genericBaselineContent}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-rose-200/70 text-[11px] text-rose-700">
                    No brand tone constraints, no audience specifics, no past performance signals.
                  </div>
                </div>

                {/* Memory-Personalized Output */}
                <div className="rounded-xl border-2 border-indigo-500 bg-indigo-50/30 p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                        {activeResult.hindsightOffline
                          ? `SQLite Brand Profile (${activeResult.target})`
                          : `Memory-Personalized (${activeResult.target})`}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          activeResult.hindsightOffline
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {activeResult.hindsightOffline
                          ? "Hindsight offline (0 memories)"
                          : `${activeResult.retrievedMemories.length} memories`}
                      </span>
                    </div>
                    <div className="text-xs text-slate-900 whitespace-pre-line leading-relaxed font-normal">
                      {activeResult.personalizedContent}
                    </div>
                    {activeResult.hashtagsOrKeywords.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {activeResult.hashtagsOrKeywords.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-white border border-indigo-200 px-2 py-0.5 text-[10px] font-medium text-indigo-700"
                          >
                            {tag.startsWith("#") ? tag : `#${tag}`}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-indigo-200/70 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(activeResult.id, activeResult.personalizedContent)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedId === activeResult.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Post
                        </>
                      )}
                    </button>

                    {scheduledIds[activeResult.id] ? (
                      <span className="text-xs font-semibold text-emerald-700">
                        ✓ Scheduled
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          addCalendarItem({
                            date: new Date(Date.now() + 86400000 * 2)
                              .toISOString()
                              .slice(0, 10),
                            platform: activeResult.platform,
                            pillar: activeResult.target,
                            topic: activeResult.topic,
                            format:
                              activeResult.target === "X Post"
                                ? "Thread"
                                : activeResult.target === "LinkedIn Post"
                                ? "Carousel"
                                : "Short Post",
                            status: "Drafted",
                            draftContent: activeResult.personalizedContent,
                          });
                          setScheduledIds((p) => ({ ...p, [activeResult.id]: true }));
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Schedule to Calendar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Key Differences + Personalization Notes */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-900">
                  {activeResult.hindsightOffline
                    ? "Key Differences: SQLite Brand Profile Applied (Hindsight Offline)"
                    : "Key Differences: How Hindsight Memory Personalized This Post"}
                </div>
                <ul className="space-y-1.5">
                  {activeResult.differencesHighlighted.map((diff, i) => (
                    <li key={i} className="text-xs text-slate-700 flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-600 shrink-0" />
                      {diff}
                    </li>
                  ))}
                </ul>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200 text-[11px]">
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                    <div className="font-semibold text-slate-800 mb-0.5">Brand Voice</div>
                    <div className="text-slate-600">{activeResult.brandVoiceApplied}</div>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                    <div className="font-semibold text-slate-800 mb-0.5">Audience Messaging</div>
                    <div className="text-slate-600">{activeResult.audienceMessagingNotes}</div>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                    <div className="font-semibold text-slate-800 mb-0.5">Non-Repetition Check</div>
                    <div className="text-slate-600">{activeResult.repetitionAvoidanceNote}</div>
                  </div>
                </div>
              </div>

              {/* Feedback Controls: Excellent / Good / Needs Improvement */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-indigo-950">
                      Rate This Generation & Teach Hindsight
                    </div>
                    <div className="text-[11px] text-indigo-800/80">
                      Your rating and notes are retained in Hindsight so future posts adapt automatically.
                    </div>
                  </div>
                  {activeResult.feedback && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        activeResult.feedback.hindsightRetained === false
                          ? "bg-amber-100 border-amber-300 text-amber-900"
                          : "bg-emerald-100 border-emerald-300 text-emerald-800"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {activeResult.feedback.hindsightRetained === false
                        ? `Saved to SQLite Only (${activeResult.feedback.rating.replace("_", " ")})`
                        : `Retained (${activeResult.feedback.rating.replace("_", " ")})`}
                    </span>
                  )}
                </div>

                {activeResult.feedback ? (
                  <div className="rounded-lg bg-white border border-emerald-200 p-3 text-xs text-slate-700 space-y-1">
                    <div>
                      <span className="font-semibold text-slate-900">Saved to Hindsight at {activeResult.feedback.retainedAt}:</span>{" "}
                      Rated <span className="uppercase font-semibold">{activeResult.feedback.rating.replace("_", " ")}</span>
                      {activeResult.feedback.note ? ` — "${activeResult.feedback.note}"` : ""}
                    </div>
                    {activeResult.feedback.directiveCreated && (
                      <div className="text-[11px] text-emerald-700 font-medium">
                        Directive created: {activeResult.feedback.directiveCreated}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={feedbackNote}
                      onChange={(e) => setFeedbackNote(e.target.value)}
                      placeholder="Optional feedback rule for Hindsight (e.g., 'Make Instagram hook shorter and include a customer metric')"
                      className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submittingFeedback}
                        onClick={() => void handleFeedback("excellent")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        <Star className="h-3.5 w-3.5" />
                        Excellent
                      </button>
                      <button
                        type="button"
                        disabled={submittingFeedback}
                        onClick={() => void handleFeedback("good")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        Good
                      </button>
                      <button
                        type="button"
                        disabled={submittingFeedback}
                        onClick={() => void handleFeedback("needs_improvement")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Needs Improvement
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Rail: Retrieved Memories & Generation History */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BrainCircuit className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Retrieved Hindsight Memories
                  </h3>
                </div>
                <span className="text-xs font-mono text-indigo-600">
                  {activeResult.retrievedMemories.length}
                </span>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {activeResult.retrievedMemories.length === 0 ? (
                  <div className="text-xs text-slate-400 italic">
                    0 memories retrieved yet.
                  </div>
                ) : (
                  activeResult.retrievedMemories.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold uppercase text-cyan-700">{m.type}</span>
                        {typeof m.score === "number" && (
                          <span className="font-mono text-slate-500">
                            rel {m.score.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <div className="text-slate-700 line-clamp-3">{m.text}</div>
                    </div>
                  ))
                )}
              </div>

              {activeResult.activeDirectives.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Directives Enforced ({activeResult.activeDirectives.length})
                  </div>
                  {activeResult.activeDirectives.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] text-emerald-900"
                    >
                      {d.content}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Session Generation History */}
            {socialGenerations.length > 1 && (
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs">
                <h3 className="text-sm font-semibold text-slate-900">
                  Generation History ({socialGenerations.length})
                </h3>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {socialGenerations.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setActiveId(g.id)}
                      className={`w-full text-left rounded-xl border p-2.5 text-xs transition-colors ${
                        activeResult.id === g.id
                          ? "border-indigo-500 bg-indigo-50/70"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{g.target}</span>
                        <span className="text-[10px] text-slate-400">{g.createdAt}</span>
                      </div>
                      <div className="text-slate-600 truncate mt-0.5">{g.topic}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <div className="mx-auto h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Columns2 className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Ready to Generate Memory-Personalized Social Content
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            Choose LinkedIn Post, Instagram Caption, X Post, Facebook Post, or Marketing Campaign Ideas above to see a live side-by-side comparison between a generic AI post and a Hindsight-personalized post.
          </p>
        </div>
      )}
    </div>
  );
}
