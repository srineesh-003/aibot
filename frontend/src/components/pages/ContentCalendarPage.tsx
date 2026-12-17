"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquareText,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Target,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import {
  CalendarCadence,
  CalendarItem,
  CalendarStatus,
  ContentFormat,
  Platform,
} from "@/types/marketing";
import { PlatformBadge, StatusBadge } from "@/components/ui/Badges";

const ALL_PLATFORMS: Platform[] = [
  "LinkedIn",
  "Instagram",
  "X",
  "Facebook",
  "Blog",
  "Newsletter",
];

const ALL_FORMATS: ContentFormat[] = [
  "Carousel",
  "Thread",
  "Deep Dive",
  "Case Study",
  "Short Post",
  "Product Update",
];

export function ContentCalendarPage() {
  const {
    calendar,
    brand,
    calendarLoading,
    calendarPlanSummary,
    calendarHindsightOffline,
    calendarRetrievedMemories,
    addCalendarItem,
    updateCalendarItem,
    deleteCalendarItem,
    generateAiCalendarPlan,
    regenerateCalendarEntry,
    saveCalendarPreferenceFeedback,
    openChatWithPrompt,
  } = useMarketingMemory();

  // AI Calendar Generator form state
  const [cadence, setCadence] = useState<CalendarCadence>("weekly");
  const [genPlatforms, setGenPlatforms] = useState<Platform[]>(["LinkedIn", "X", "Instagram"]);
  const [genFormats, setGenFormats] = useState<ContentFormat[]>([
    "Carousel",
    "Thread",
    "Short Post",
  ]);
  const [genObjective, setGenObjective] = useState(
    "Generate qualified enterprise AI engineering leads while closing Security & Guardrails gap"
  );
  const [genStartDate, setGenStartDate] = useState("2026-12-18");
  const [replacePlanned, setReplacePlanned] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genSuccessMsg, setGenSuccessMsg] = useState<string | null>(null);

  // Calendar Preference Feedback memory input
  const [prefInput, setPrefInput] = useState("");
  const [prefSaving, setPrefSaving] = useState(false);
  const [prefStatus, setPrefStatus] = useState<string | null>(null);

  // Calendar view state
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [statusFilter, setStatusFilter] = useState<CalendarStatus | "All">("All");
  const [platformFilter, setPlatformFilter] = useState<Platform | "All">("All");
  const [monthDate, setMonthDate] = useState(new Date(2026, 11, 1));

  // Edit / Regenerate / Save modal state
  const [editDraft, setEditDraft] = useState<CalendarItem | null>(null);
  const [regenInstruction, setRegenInstruction] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Manual Add Slot modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newDate, setNewDate] = useState("2026-12-26");
  const [newPlatform, setNewPlatform] = useState<Platform>("LinkedIn");
  const [newFormat, setNewFormat] = useState<ContentFormat>("Carousel");
  const [newPillar, setNewPillar] = useState(brand.contentPillars[0] ?? "Agent Reliability & Eval");
  const [newTopic, setNewTopic] = useState("");
  const [newIdea, setNewIdea] = useState("");
  const [newAudience, setNewAudience] = useState(
    brand.audienceSegments[0]?.name ?? "VP / Head of AI Engineering"
  );
  const [newObjective, setNewObjective] = useState("Drive technical authority & doc clicks");

  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const monthLabel = monthDate.toLocaleString("en-US", { month: "long", year: "numeric" });

  const filteredItems = useMemo(() => {
    return calendar
      .filter((c) => {
        const sOk = statusFilter === "All" || c.status === statusFilter;
        const pOk = platformFilter === "All" || c.platform === platformFilter;
        return sOk && pOk;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [calendar, statusFilter, platformFilter]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: { day: number | null; dateStr: string | null }[] = [];

    for (let i = 0; i < firstDay; i++) cells.push({ day: null, dateStr: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({ day: d, dateStr: `${year}-${mm}-${dd}` });
    }
    return cells;
  }, [year, month]);

  const togglePlatform = (p: Platform) => {
    setGenPlatforms((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
    );
  };

  const toggleFormat = (f: ContentFormat) => {
    setGenFormats((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    );
  };

  const handleGenerateCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);
    setGenSuccessMsg(null);
    const res = await generateAiCalendarPlan({
      cadence,
      platforms: genPlatforms.length > 0 ? genPlatforms : ["LinkedIn", "X"],
      marketingObjective: genObjective,
      formats: genFormats.length > 0 ? genFormats : ["Carousel", "Thread"],
      startDate: genStartDate,
      replaceExistingPlanned: replacePlanned,
    });
    if (res.ok) {
      setGenSuccessMsg(
        res.hindsightOffline
          ? `Generated ${res.count ?? 0} ${cadence} calendar entries using SQLite brand profile & gaps (Warning: Hindsight offline — 0 Hindsight memories used).`
          : `Generated ${res.count ?? 0} ${cadence} calendar entries grounded in Hindsight memory!`
      );
    } else {
      setGenError(res.error ?? "Failed to generate AI content calendar.");
    }
  };

  const handleSavePreference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefInput.trim() || prefSaving) return;
    setPrefSaving(true);
    setPrefStatus(null);
    const res = await saveCalendarPreferenceFeedback(prefInput.trim());
    setPrefSaving(false);
    if (res.ok) {
      setPrefInput("");
      setPrefStatus(
        res.hindsightOffline
          ? `Saved preference locally in SQLite (Hindsight offline — not yet retained in Hindsight).`
          : `Saved calendar preference to Hindsight${res.directiveCreated ? ` (${res.directiveCreated})` : ""}!`
      );
      setTimeout(() => setPrefStatus(null), 5000);
    } else {
      setPrefStatus(res.error ?? "Failed to store calendar preference.");
    }
  };

  const openEditor = (item: CalendarItem) => {
    setEditDraft({ ...item });
    setRegenInstruction("");
    setEditError(null);
  };

  const handleSaveEditedEntry = () => {
    if (!editDraft) return;
    updateCalendarItem(editDraft.id, editDraft);
    setEditDraft(null);
  };

  const handleRegenerateEntry = async () => {
    if (!editDraft || regenerating) return;
    setRegenerating(true);
    setEditError(null);
    const res = await regenerateCalendarEntry(editDraft.id, regenInstruction);
    setRegenerating(false);
    if (res.ok && res.item) {
      setEditDraft(res.item);
      setRegenInstruction("");
    } else {
      setEditError(res.error ?? "Failed to regenerate entry.");
    }
  };

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    addCalendarItem({
      date: newDate,
      platform: newPlatform,
      format: newFormat,
      pillar: newPillar,
      topic: newTopic.trim(),
      contentIdea: newIdea.trim() || newTopic.trim(),
      targetAudience: newAudience.trim(),
      marketingObjective: newObjective.trim(),
      status: "Planned",
    });
    setNewTopic("");
    setNewIdea("");
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      {/* AI Content Calendar Generator Panel */}
      <form
        onSubmit={handleGenerateCalendar}
        className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                AI Content Calendar Generator
              </h2>
              <p className="text-xs text-slate-500">
                Generates a weekly or monthly schedule grounded in your brand profile, target audience, past performance, content gaps, and Hindsight voice/calendar preferences.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 bg-slate-50">
            <button
              type="button"
              onClick={() => setCadence("weekly")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                cadence === "weekly"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Weekly Plan (7d)
            </button>
            <button
              type="button"
              onClick={() => setCadence("monthly")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                cadence === "monthly"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Monthly Plan (30d)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Marketing Objective
            </label>
            <input
              type="text"
              required
              value={genObjective}
              onChange={(e) => setGenObjective(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={genStartDate}
              onChange={(e) => setGenStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="lg:col-span-3 flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={replacePlanned}
                onChange={(e) => setReplacePlanned(e.target.checked)}
                className="rounded border-slate-300 accent-indigo-600"
              />
              Replace existing &ldquo;Planned&rdquo; slots
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Content Platforms
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_PLATFORMS.map((p) => {
                const active = genPlatforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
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

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Content Formats
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_FORMATS.map((f) => {
                const active = genFormats.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => toggleFormat(f)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {genError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 flex items-center gap-2 text-xs text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{genError}</span>
          </div>
        )}

        {genSuccessMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center gap-2 text-xs text-emerald-900">
            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{genSuccessMsg}</span>
          </div>
        )}

        {calendarPlanSummary && (
          <div
            className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
              calendarHindsightOffline
                ? "bg-amber-50 border-amber-300"
                : "bg-indigo-50/70 border-indigo-200"
            }`}
          >
            <div
              className={`flex items-center gap-1.5 font-semibold ${
                calendarHindsightOffline ? "text-amber-950" : "text-indigo-900"
              }`}
            >
              <BrainCircuit
                className={`h-4 w-4 ${
                  calendarHindsightOffline ? "text-amber-600" : "text-indigo-600"
                }`}
              />
              {calendarHindsightOffline
                ? "Offline SQLite Calendar Strategy (Hindsight Offline — 0 memories recalled)"
                : `Hindsight-Grounded Calendar Strategy (${calendarRetrievedMemories.length} memories recalled)`}
            </div>
            <p className={calendarHindsightOffline ? "text-amber-950" : "text-indigo-950"}>
              {calendarPlanSummary}
            </p>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={calendarLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2.5 text-xs font-semibold text-white shadow-xs"
          >
            {calendarLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {calendarLoading
              ? "Recalling Hindsight & Generating Schedule..."
              : `Generate ${cadence === "weekly" ? "Weekly" : "Monthly"} AI Calendar`}
          </button>
        </div>
      </form>

      {/* Remember Calendar Preferences Feedback Bar */}
      <form
        onSubmit={handleSavePreference}
        className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center gap-3 shadow-2xs"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 shrink-0">
          <BrainCircuit className="h-4 w-4 text-violet-600" />
          Remember Calendar Preference:
        </div>
        <input
          type="text"
          value={prefInput}
          onChange={(e) => setPrefInput(e.target.value)}
          placeholder="e.g., Schedule LinkedIn Carousels on Tue/Thu, avoid weekend posts, prioritize Security topics"
          className="flex-1 min-w-[240px] rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={prefSaving}
          className="rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
        >
          {prefSaving ? "Saving..." : "Save Preference to Hindsight"}
        </button>
        {prefStatus && (
          <span className="text-xs font-medium text-emerald-700 w-full">{prefStatus}</span>
        )}
      </form>

      {/* Calendar View Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 bg-slate-50">
            <button
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === "list" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
              }`}
            >
              Detailed Cards ({filteredItems.length})
            </button>
            <button
              onClick={() => setViewMode("grid")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === "grid" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
              }`}
            >
              Month Grid
            </button>
          </div>

          {viewMode === "grid" && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setMonthDate(new Date(year, month - 1, 1))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4 text-slate-600" />
              </button>
              <span className="text-sm font-semibold text-slate-900 min-w-32 text-center">
                {monthLabel}
              </span>
              <button
                onClick={() => setMonthDate(new Date(year, month + 1, 1))}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4 text-slate-600" />
              </button>
            </div>
          )}

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as Platform | "All")}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="All">All Platforms</option>
            {ALL_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CalendarStatus | "All")}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Planned">Planned</option>
            <option value="Drafted">Drafted</option>
            <option value="Approved">Approved</option>
            <option value="Published">Published</option>
          </select>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800"
        >
          <Plus className="h-4 w-4" />
          Add Manual Entry
        </button>
      </div>

      {/* Detailed Schedule Cards View (Displays Date, Topic, Platform, Content Idea, Target Audience, Marketing Objective) */}
      {viewMode === "list" ? (
        <div className="space-y-3.5">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              onClick={() => openEditor(item)}
              className="rounded-2xl bg-white border border-slate-200 p-5 hover:border-indigo-400 cursor-pointer transition-colors shadow-2xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white px-2.5 py-1 text-xs font-semibold tabular-nums">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {item.date}
                  </span>
                  <PlatformBadge platform={item.platform} />
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {item.format}
                  </span>
                  <StatusBadge status={item.status} />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditor(item);
                    }}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit / Regenerate
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openChatWithPrompt(
                        `Draft the ${item.platform} ${item.format} scheduled for ${item.date}: "${item.topic}". Content idea: ${item.contentIdea}. Target audience: ${item.targetAudience}.`
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                    Draft
                  </button>
                </div>
              </div>

              <div>
                <div className="text-base font-bold text-slate-900">{item.topic}</div>
                <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Content Idea: </span>
                  {item.contentIdea}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-start gap-2">
                  <Users className="h-3.5 w-3.5 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-700">Target Audience: </span>
                    <span className="text-slate-800">{item.targetAudience}</span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-start gap-2">
                  <Target className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-700">Marketing Objective: </span>
                    <span className="text-slate-800">{item.marketingObjective}</span>
                  </div>
                </div>
              </div>

              {item.rationale && (
                <div className="text-[11px] text-indigo-700 bg-indigo-50/60 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <BrainCircuit className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.rationale}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        /* Month Grid View */
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <div className="min-w-[720px]">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div
                    key={d}
                    className="py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {calendarCells.map((cell, idx) => {
              const items = cell.dateStr
                ? filteredItems.filter((i) => i.date === cell.dateStr)
                : [];
              return (
                <div
                  key={idx}
                  className={`min-h-28 p-2 ${cell.day ? "bg-white" : "bg-slate-50/50"}`}
                >
                  {cell.day && (
                    <>
                      <div className="text-xs font-semibold text-slate-500 mb-1.5">{cell.day}</div>
                      <div className="space-y-1.5">
                        {items.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => openEditor(item)}
                            className="w-full text-left rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/50 p-1.5 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-bold text-indigo-700">
                                {item.platform}
                              </span>
                              <span className="text-[9px] font-medium text-slate-500">
                                {item.status}
                              </span>
                            </div>
                            <div className="text-[11px] font-medium text-slate-800 line-clamp-2 mt-0.5 leading-tight">
                              {item.topic}
                            </div>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit, Regenerate & Save Entry Modal */}
      {editDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Edit, Regenerate & Save Calendar Entry
                </h3>
                <p className="text-xs text-slate-500">
                  Modify fields manually or ask Hindsight AI to regenerate this slot with custom feedback.
                </p>
              </div>
              <button
                onClick={() => setEditDraft(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* AI Regenerate Box */}
            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-indigo-950 flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5 text-indigo-600" />
                Regenerate This Entry Using Hindsight Memory
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={regenInstruction}
                  onChange={(e) => setRegenInstruction(e.target.value)}
                  placeholder="Optional instruction (e.g., 'Focus on OpenTelemetry cost reduction for Staff Engineers')"
                  className="flex-1 min-w-[220px] rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={regenerating}
                  onClick={() => void handleRegenerateEntry()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {regenerating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {regenerating ? "Regenerating..." : "Regenerate Entry"}
                </button>
              </div>
              {editError && <div className="text-xs text-rose-700">{editError}</div>}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={editDraft.date}
                  onChange={(e) => setEditDraft({ ...editDraft, date: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Platform</label>
                <select
                  value={editDraft.platform}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, platform: e.target.value as Platform })
                  }
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {ALL_PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Format</label>
                <select
                  value={editDraft.format}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, format: e.target.value as ContentFormat })
                  }
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {ALL_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={editDraft.status}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, status: e.target.value as CalendarStatus })
                  }
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="Planned">Planned</option>
                  <option value="Drafted">Drafted</option>
                  <option value="Approved">Approved</option>
                  <option value="Published">Published</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Topic</label>
              <input
                type="text"
                value={editDraft.topic}
                onChange={(e) => setEditDraft({ ...editDraft, topic: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Content Idea
              </label>
              <textarea
                rows={2}
                value={editDraft.contentIdea}
                onChange={(e) => setEditDraft({ ...editDraft, contentIdea: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Target Audience
                </label>
                <input
                  type="text"
                  value={editDraft.targetAudience}
                  onChange={(e) => setEditDraft({ ...editDraft, targetAudience: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Marketing Objective
                </label>
                <input
                  type="text"
                  value={editDraft.marketingObjective}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, marketingObjective: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Draft Copy / Notes
              </label>
              <textarea
                rows={3}
                value={editDraft.draftContent ?? editDraft.notes ?? ""}
                onChange={(e) => setEditDraft({ ...editDraft, draftContent: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  deleteCalendarItem(editDraft.id);
                  setEditDraft(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Entry
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const item = editDraft;
                    setEditDraft(null);
                    openChatWithPrompt(
                      `Write the full ${item.platform} ${item.format} for ${item.date}: "${item.topic}". Content idea: ${item.contentIdea}`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Draft in AI Chat
                </button>
                <button
                  type="button"
                  onClick={handleSaveEditedEntry}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Entry
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Calendar Slot Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">Add Manual Calendar Entry</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddSlot} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Topic</label>
                <input
                  required
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="e.g., How to cap token budgets per tenant"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Content Idea</label>
                <input
                  value={newIdea}
                  onChange={(e) => setNewIdea(e.target.value)}
                  placeholder="Brief hook or post concept..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Target Audience</label>
                  <input
                    value={newAudience}
                    onChange={(e) => setNewAudience(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Marketing Objective
                  </label>
                  <input
                    value={newObjective}
                    onChange={(e) => setNewObjective(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Publish Date</label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Platform</label>
                  <select
                    value={newPlatform}
                    onChange={(e) => setNewPlatform(e.target.value as Platform)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    {ALL_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Format</label>
                  <select
                    value={newFormat}
                    onChange={(e) => setNewFormat(e.target.value as ContentFormat)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    {ALL_FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Pillar</label>
                  <select
                    value={newPillar}
                    onChange={(e) => setNewPillar(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    {brand.contentPillars.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  Add to Calendar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
