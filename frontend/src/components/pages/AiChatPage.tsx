"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  Info,
  Loader2,
  MessageSquareText,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import { ChatMessage, Platform } from "@/types/marketing";
import { PlatformBadge } from "@/components/ui/Badges";

const QUICK_PROMPTS = [
  "What content gaps should we prioritize next week based on our past performance?",
  "Draft a LinkedIn Carousel on zero-trust tool permissions for enterprise AI agents",
  "Write an X thread repurposing our FinLedger $42k/mo case study",
  "What strategies worked vs. didn't work for us previously?",
];

export function AiChatPage() {
  const {
    brand,
    chatMessages,
    chatPrefill,
    setChatPrefill,
    chatLoading,
    sendChatMessage,
    submitChatFeedback,
    addCalendarItem,
    hindsightHealth,
    liveDirectives,
    liveMemories,
    bootstrapSampleToHindsight,
    bootstrapping,
  } = useMarketingMemory();

  const [input, setInput] = useState(() => chatPrefill);
  const [targetPlatform, setTargetPlatform] = useState<Platform>("LinkedIn");
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraftText, setEditDraftText] = useState("");
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackSubmittingId, setFeedbackSubmittingId] = useState<string | null>(null);
  const [scheduledMsgIds, setScheduledMsgIds] = useState<Record<string, boolean>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages.length, chatLoading]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || chatLoading) return;
    const textToSend = input;
    setInput("");
    if (chatPrefill) setChatPrefill("");
    await sendChatMessage(textToSend, { platform: targetPlatform });
  };

  const startEditing = (msg: ChatMessage) => {
    if (!msg.draft) return;
    setEditingMsgId(msg.id);
    setEditDraftText(msg.draft.content);
    setFeedbackNote("");
  };

  const handleSaveEdit = async (msgId: string) => {
    setFeedbackSubmittingId(msgId);
    const res = await submitChatFeedback(msgId, "edited", editDraftText, feedbackNote);
    setFeedbackSubmittingId(null);
    if (res.ok) {
      setEditingMsgId(null);
      setFeedbackNote("");
    }
  };

  const handleApprove = async (msgId: string) => {
    setFeedbackSubmittingId(msgId);
    await submitChatFeedback(msgId, "approved");
    setFeedbackSubmittingId(null);
  };

  const handleReject = async (msgId: string) => {
    const note =
      feedbackNote.trim() ||
      "Too generic; anchor in concrete production telemetry and avoid hype.";
    setFeedbackSubmittingId(msgId);
    await submitChatFeedback(msgId, "rejected", undefined, note);
    setFeedbackSubmittingId(null);
    setFeedbackNote("");
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Main Chat Workspace */}
      <div className="xl:col-span-8 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col h-[calc(100vh-8.5rem)] min-h-[580px]">
        {/* Chat Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <MessageSquareText className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                AI Marketing Strategy & Content Studio
              </h2>
              <p className="text-[11px] text-slate-500">
                Hindsight Recall → Memory-Aware Generation → Retain Feedback ({hindsightHealth.bankId})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500 font-medium">Channel bias:</span>
            <select
              value={targetPlatform}
              onChange={(e) => setTargetPlatform(e.target.value as Platform)}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium bg-white"
            >
              <option value="LinkedIn">LinkedIn</option>
              <option value="X">X</option>
              <option value="Blog">Blog</option>
              <option value="Newsletter">Newsletter</option>
            </select>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {chatMessages.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-3">
              <div className="mx-auto h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                Ask a Strategy Question or Generate Memory-Grounded Content
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Every prompt queries Hindsight (<code className="bg-slate-200/70 px-1 rounded">recall()</code> + active directives) first, shows exactly which memories were retrieved, and learns from your feedback.
              </p>
              {hindsightHealth.connected && hindsightHealth.totalMemories === 0 && (
                <button
                  type="button"
                  onClick={() => void bootstrapSampleToHindsight()}
                  disabled={bootstrapping}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  {bootstrapping ? "Seeding..." : "Seed Sample Brand & History into Hindsight"}
                </button>
              )}
            </div>
          )}

          {chatMessages.map((msg) => {
            const isUser = msg.role === "user";
            const isEditing = editingMsgId === msg.id;
            const isSubmittingFeedback = feedbackSubmittingId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[94%] sm:max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? "bg-indigo-600 text-white rounded-br-sm"
                      : msg.isError
                      ? "bg-rose-50 border border-rose-200 text-rose-900 rounded-bl-sm w-full"
                      : "bg-slate-50 border border-slate-200 text-slate-800 rounded-bl-sm w-full"
                  }`}
                >
                  {msg.isError && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 mb-1.5">
                      <AlertTriangle className="h-4 w-4" />
                      API Error
                    </div>
                  )}

                  <div className="whitespace-pre-line">{msg.content}</div>

                  {/* Hindsight Offline or Missing Memories Notice */}
                  {!isUser && !msg.isError && msg.hindsightWarning && (
                    <div className="mt-3 rounded-xl bg-amber-50 border border-amber-300 p-3 flex items-start gap-2 text-xs text-amber-950">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Hindsight Offline Warning:</strong> {msg.hindsightWarning}
                      </span>
                    </div>
                  )}

                  {!isUser && msg.missingMemories && !msg.hindsightWarning && !msg.isError && (
                    <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-900">
                      <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        No prior memories matched this query in Hindsight bank{" "}
                        <code className="bg-amber-100 px-1 rounded">{hindsightHealth.bankId}</code>.
                        Save your Brand Profile, log published posts, or provide feedback below so future responses recall your brand context.
                      </span>
                    </div>
                  )}

                  {/* How Retrieved Hindsight Memories Influenced the Output */}
                  {!isUser &&
                    ((msg.retrievedMemories && msg.retrievedMemories.length > 0) ||
                      (msg.influenceSummary && msg.influenceSummary.length > 0)) && (
                      <div className="mt-4 rounded-xl bg-white border border-indigo-100 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                            <BrainCircuit className="h-3.5 w-3.5" />
                            Retrieved Hindsight Memories & Influence (
                            {msg.retrievedMemories?.length ?? 0} recalled)
                          </div>
                          {msg.usedProvider && (
                            <span className="text-[10px] font-mono text-slate-400">
                              via {msg.usedProvider}
                            </span>
                          )}
                        </div>

                        {msg.influenceSummary && msg.influenceSummary.length > 0 && (
                          <div className="rounded-lg bg-indigo-50/70 border border-indigo-100 p-2.5 space-y-1">
                            <div className="text-[11px] font-semibold text-indigo-900">
                              How retrieved memories shaped this output:
                            </div>
                            <ul className="space-y-1">
                              {msg.influenceSummary.map((item, idx) => (
                                <li
                                  key={idx}
                                  className="text-xs text-indigo-950 flex items-start gap-1.5"
                                >
                                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                                  {item}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {msg.retrievedMemories && msg.retrievedMemories.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                            {msg.retrievedMemories.map((mem) => (
                              <div
                                key={mem.id}
                                className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="px-1.5 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-[10px] font-semibold uppercase text-cyan-800">
                                    {mem.type}
                                  </span>
                                  {typeof mem.score === "number" && (
                                    <span className="text-[10px] font-mono text-slate-500">
                                      rel {mem.score.toFixed(2)}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-700 line-clamp-3 leading-snug">
                                  {mem.text}
                                </div>
                                {mem.tags && mem.tags.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {mem.tags.slice(0, 3).map((t) => (
                                      <span
                                        key={t}
                                        className="text-[10px] text-slate-500 bg-white border border-slate-200 rounded px-1"
                                      >
                                        #{t}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.activeDirectives && msg.activeDirectives.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-600">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="font-semibold">Directives applied:</span>
                            {msg.activeDirectives.map((d) => (
                              <span
                                key={d.id}
                                className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] text-emerald-800"
                              >
                                {d.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                  {/* Generated Draft Card + Real Hindsight Feedback Loop */}
                  {!isUser && msg.draft && (
                    <div className="mt-4 rounded-xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
                      <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <PlatformBadge platform={msg.draft.platform} />
                          <span className="text-xs font-medium text-slate-200">
                            {msg.draft.format} • {msg.draft.pillar}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            msg.hindsightOffline || msg.missingMemories
                              ? "text-amber-300"
                              : "text-emerald-400"
                          }`}
                        >
                          {msg.hindsightOffline
                            ? "SQLite Draft (Hindsight Offline)"
                            : msg.missingMemories
                            ? "Baseline Draft (0 Hindsight Memories)"
                            : "Memory-Grounded Draft"}
                        </span>
                      </div>

                      <div className="p-4 space-y-3">
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <textarea
                              rows={7}
                              value={editDraftText}
                              onChange={(e) => setEditDraftText(e.target.value)}
                              className="w-full rounded-xl border border-indigo-300 p-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={feedbackNote}
                              onChange={(e) => setFeedbackNote(e.target.value)}
                              placeholder="Feedback rule to retain in Hindsight (e.g., 'Always open with P99 latency metric')"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isSubmittingFeedback}
                                onClick={() => void handleSaveEdit(msg.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white"
                              >
                                <BrainCircuit className="h-3.5 w-3.5" />
                                {isSubmittingFeedback
                                  ? "Retaining..."
                                  : "Save Edit & Retain in Hindsight"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                              {msg.draft.content}
                            </div>

                            {!msg.feedback && (
                              <input
                                type="text"
                                value={feedbackNote}
                                onChange={(e) => setFeedbackNote(e.target.value)}
                                placeholder="Optional critique or preference for Hindsight before clicking Approve / Reject..."
                                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none"
                              />
                            )}
                          </>
                        )}

                        {!isEditing && (
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                            {msg.feedback ? (
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold px-2.5 py-1 rounded-lg border ${
                                    msg.feedback.hindsightRetained === false
                                      ? "text-amber-800 bg-amber-50 border-amber-200"
                                      : "text-emerald-700 bg-emerald-50 border-emerald-200"
                                  }`}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {msg.feedback.hindsightRetained === false
                                    ? `Saved Locally Only — Hindsight Offline (${msg.feedback.action})`
                                    : `Retained to Hindsight (${msg.feedback.action})`}
                                </span>
                                <span className="text-slate-600">
                                  {msg.feedback.learnedRule}
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isSubmittingFeedback}
                                    onClick={() => void handleApprove(msg.id)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 text-xs font-semibold text-emerald-700"
                                  >
                                    <ThumbsUp className="h-3.5 w-3.5" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSubmittingFeedback}
                                    onClick={() => startEditing(msg)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1.5 text-xs font-semibold text-indigo-700"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    Edit & Teach
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSubmittingFeedback}
                                    onClick={() => void handleReject(msg.id)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700"
                                  >
                                    <ThumbsDown className="h-3.5 w-3.5" />
                                    Reject
                                  </button>
                                </div>

                                {scheduledMsgIds[msg.id] ? (
                                  <span className="text-xs font-semibold text-emerald-600">
                                    ✓ Added to Calendar
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      addCalendarItem({
                                        date: new Date(Date.now() + 86400000 * 2)
                                          .toISOString()
                                          .slice(0, 10),
                                        platform: msg.draft!.platform,
                                        pillar: msg.draft!.pillar,
                                        topic: msg.draft!.topic,
                                        format: msg.draft!.format,
                                        status: "Drafted",
                                        draftContent: msg.draft!.content,
                                      });
                                      setScheduledMsgIds((p) => ({ ...p, [msg.id]: true }));
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <CalendarPlus className="h-3.5 w-3.5" />
                                    Schedule
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                <span className="mt-1 text-[10px] text-slate-400 px-1">{msg.timestamp}</span>
              </div>
            );
          })}

          {chatLoading && (
            <div className="flex items-center gap-2 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-3 w-fit">
              <Loader2 className="h-4 w-4 animate-spin" />
              Recalling relevant memories from Hindsight & generating response...
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Quick Prompts + Input Composer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5 rounded-b-2xl">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => setInput(qp)}
                className="rounded-full bg-white border border-slate-200 hover:border-indigo-300 px-3 py-1 text-[11px] font-medium text-slate-600 hover:text-indigo-700 transition-colors"
              >
                {qp}
              </button>
            ))}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask strategy questions or generate memory-grounded content..."
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={chatLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>
      </div>

      {/* Live Hindsight Bank State Sidebar */}
      <div className="xl:col-span-4 space-y-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Active Hindsight Directives
              </h3>
            </div>
            <span className="text-xs font-semibold text-indigo-600">
              {liveDirectives.length} live
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Hard constraints stored in Hindsight from your brand settings and feedback critiques.
          </p>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {liveDirectives.length === 0 ? (
              <div className="text-xs text-slate-400 italic">
                No directives synced to Hindsight yet.
              </div>
            ) : (
              liveDirectives.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-2.5 text-xs"
                >
                  <div className="font-semibold text-emerald-900">{d.name}</div>
                  <div className="mt-0.5 text-slate-700">{d.content}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Recent Persisted Memories
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-500">{liveMemories.length}</span>
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {liveMemories.length === 0 ? (
              <div className="text-xs text-slate-400 italic">
                {hindsightHealth.connected
                  ? "Memory bank is currently empty. Seed sample data or retain your brand profile."
                  : "Connect Hindsight to view persisted memories."}
              </div>
            ) : (
              liveMemories.slice(0, 6).map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold uppercase text-indigo-700">
                      {m.type ?? "memory"}
                    </span>
                    <span className="text-slate-400">{m.context}</span>
                  </div>
                  <div className="text-slate-700 line-clamp-2">{m.text}</div>
                </div>
              ))
            )}
          </div>
          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
            Brand: {brand.name} • Bank: <code className="font-mono">{hindsightHealth.bankId}</code>
          </div>
        </div>
      </div>
    </div>
  );
}
