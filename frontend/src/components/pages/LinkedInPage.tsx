"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  Layers,
  Loader2,
  Lock,
  Power,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import type {
  AuditLogItem,
  LinkedInConnectionStatus,
  LinkedInDraftItem,
  LinkedInDraftType,
} from "@/types/marketing";

interface DiagnosticItem {
  id: string;
  name: string;
  status: "pass" | "fail" | "blocked";
  detail: string;
}

export function LinkedInPage() {
  const { brand, openChatWithPrompt } = useMarketingMemory();

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<LinkedInConnectionStatus | null>(null);
  const [drafts, setDrafts] = useState<LinkedInDraftItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Generator state
  const [postType, setPostType] = useState<LinkedInDraftType>("post");
  const [topic, setTopic] = useState("");
  const [pillar, setPillar] = useState(brand.contentPillars[0] ?? "Agent Reliability & Eval");
  const [objective, setObjective] = useState(
    "Share concrete architectural telemetry and spark engineering discussion"
  );
  const [visibility, setVisibility] = useState<"PUBLIC" | "CONNECTIONS">("PUBLIC");
  const [generating, setGenerating] = useState(false);

  // Active editing/previewing draft
  const [selectedDraft, setSelectedDraft] = useState<LinkedInDraftItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editSlidesText, setEditSlidesText] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [confirmPublishChecked, setConfirmPublishChecked] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);

  // Testing / Diagnostics
  const [runningTests, setRunningTests] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const loadLinkedInState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/linkedin/status?brandId=${encodeURIComponent(brand.id)}`);
      const json = (await res.json()) as {
        ok: boolean;
        status?: LinkedInConnectionStatus;
        drafts?: LinkedInDraftItem[];
        auditLogs?: AuditLogItem[];
        error?: string;
      };
      if (json.ok && json.status) {
        setStatus(json.status);
        const list = json.drafts ?? [];
        setDrafts(list);
        setAuditLogs(json.auditLogs ?? []);
        if (list.length > 0 && !selectedDraft) {
          setSelectedDraft(list[0]);
          setEditTitle(list[0].title);
          setEditContent(list[0].content);
          setEditSlidesText(list[0].carouselSlides.join("\n"));
        }
      } else {
        setErrorMsg(json.error ?? "Failed to load LinkedIn status.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error checking LinkedIn status.");
    } finally {
      setLoading(false);
    }
  }, [brand.id, selectedDraft]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLinkedInState();
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const oauthRes = params.get("linkedin_oauth");
        const msg = params.get("linkedin_msg");
        if (oauthRes === "connected") {
          setNoticeMsg(msg || "LinkedIn account connected cleanly via official OAuth 2.0.");
        } else if (oauthRes === "error") {
          setErrorMsg(msg || "LinkedIn OAuth callback returned an error.");
        }
        if (oauthRes) {
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete("linkedin_oauth");
          cleanUrl.searchParams.delete("linkedin_msg");
          window.history.replaceState({}, "", cleanUrl.toString());
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLinkedInState]);

  const handleSelectDraft = (draft: LinkedInDraftItem) => {
    setSelectedDraft(draft);
    setEditTitle(draft.title);
    setEditContent(draft.content);
    setEditSlidesText(draft.carouselSlides.join("\n"));
    setConfirmPublishChecked(false);
    setErrorMsg(null);
  };

  const handleConnect = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    const res = await fetch("/api/linkedin/auth");
    const json = (await res.json()) as {
      ok: boolean;
      authUrl?: string;
      error?: string;
    };
    if (!json.ok || !json.authUrl) {
      setErrorMsg(
        json.error ||
          "LinkedIn OAuth credentials are not configured in frontend/.env.local yet."
      );
      return;
    }
    window.location.assign(json.authUrl);
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch("/api/linkedin/disconnect", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        revokedRemote?: boolean;
        error?: string;
      };
      if (json.ok) {
        setNoticeMsg(
          `LinkedIn account disconnected and local encrypted token deleted${json.revokedRemote ? " (remote token revoked)." : "."}`
        );
        await loadLinkedInState();
      } else {
        setErrorMsg(json.error ?? "Failed to disconnect.");
      }
    } finally {
      setDisconnecting(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setRunningTests(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/linkedin/test", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        checkedAt?: string;
        checks?: DiagnosticItem[];
        error?: string;
      };
      if (json.ok && json.checks) {
        setDiagnostics(json.checks);
        setCheckedAt(json.checkedAt ?? null);
        await loadLinkedInState();
      } else {
        setErrorMsg(json.error ?? "Diagnostic test failed.");
      }
    } finally {
      setRunningTests(false);
    }
  };

  const handleGenerateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || generating) return;
    setGenerating(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch("/api/linkedin/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          postType,
          topic: topic.trim(),
          pillar,
          objective: objective.trim(),
          visibility,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        draft?: LinkedInDraftItem;
        error?: string;
      };
      if (json.ok && json.draft) {
        setTopic("");
        setNoticeMsg(
          `Generated draft-only LinkedIn ${json.draft.postType}. Edit, preview, and manually approve before publishing.`
        );
        await loadLinkedInState();
        handleSelectDraft(json.draft);
      } else {
        setErrorMsg(json.error ?? "Failed to generate LinkedIn draft.");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveOrApproveDraft = async (action: "edit" | "approve") => {
    if (!selectedDraft) return;
    setSavingDraft(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch("/api/linkedin/draft", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedDraft.id,
          action,
          title: editTitle,
          content: editContent,
          carouselSlides: editSlidesText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          visibility,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        draft?: LinkedInDraftItem;
        error?: string;
      };
      if (json.ok && json.draft) {
        setSelectedDraft(json.draft);
        setNoticeMsg(
          action === "approve"
            ? "Draft manually approved. You may now publish when connected with w_member_social."
            : "Draft changes saved (manual approval reset — re-approve when ready)."
        );
        await loadLinkedInState();
      } else {
        setErrorMsg(json.error ?? "Failed to update draft.");
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    const res = await fetch(`/api/linkedin/draft?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (selectedDraft?.id === id) {
        setSelectedDraft(null);
      }
      await loadLinkedInState();
    }
  };

  const handlePublish = async () => {
    if (!selectedDraft || !confirmPublishChecked) return;
    setPublishingId(selectedDraft.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch("/api/linkedin/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: selectedDraft.id,
          confirmApproveAndPublish: true,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        draft?: LinkedInDraftItem;
        postUrl?: string;
        error?: string;
      };
      if (json.ok && json.draft) {
        setSelectedDraft(json.draft);
        setConfirmPublishChecked(false);
        setNoticeMsg(
          `Published to your LinkedIn profile! ${json.postUrl ? `Post URL: ${json.postUrl}` : ""}`
        );
        await loadLinkedInState();
      } else {
        if (json.draft) setSelectedDraft(json.draft);
        setErrorMsg(json.error ?? "LinkedIn publishing failed.");
        await loadLinkedInState();
      }
    } finally {
      setPublishingId(null);
    }
  };

  const publishedDrafts = drafts.filter((d) => d.status === "published");

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-950 via-slate-900 to-violet-950 p-6 text-white shadow-sm border border-indigo-900/40">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-indigo-200">
              <Share2 className="h-3.5 w-3.5" />
              Official LinkedIn OAuth 2.0 & Personal Profile Testing
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              LinkedIn Account Integration, Publishing & Test Suite
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Connect your personal LinkedIn profile via official 3-legged OAuth 2.0 (OpenID Connect
              + optional <code className="bg-white/10 px-1 rounded">w_member_social</code>).
              Tokens are encrypted with AES-256-GCM on the backend and bound to an HTTP-only
              session. Starts in <strong>draft-only mode</strong> and never publishes without
              explicit manual approval.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {status?.connected ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-xs font-semibold text-emerald-200">
                  <CheckCircle2 className="h-4 w-4" />
                  Connected: {status.profile?.name}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  disabled={disconnecting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 px-3.5 py-2 text-xs font-semibold text-rose-100"
                >
                  <Power className="h-3.5 w-3.5" />
                  {disconnecting ? "Revoking..." : "Disconnect"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleConnect()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A66C2] hover:bg-[#004182] px-4 py-2.5 text-xs font-semibold text-white shadow-sm"
              >
                <Share2 className="h-4 w-4" />
                Connect LinkedIn Account
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleRunDiagnostics()}
              disabled={runningTests}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2.5 text-xs font-semibold text-white"
            >
              {runningTests ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="h-3.5 w-3.5" />
              )}
              Test Connection
            </button>
          </div>
        </div>
      </div>

      {/* Notices & Errors */}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5">
          <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {noticeMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 flex items-start gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Env Configuration Warning when LINKEDIN_CLIENT_ID/SECRET unset */}
      {!loading && status && !status.configured && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 text-xs text-amber-950 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            LinkedIn OAuth App Not Configured Yet (Draft-Only Mode Active)
          </div>
          <p>
            To enable real personal profile connection and publishing, configure{" "}
            <code className="bg-amber-100 px-1 rounded">
              {status.missingEnvVars.join(", ")}
            </code>{" "}
            and <code className="bg-amber-100 px-1 rounded">LINKEDIN_REDIRECT_URI</code> in
            server-only <code className="bg-amber-100 px-1 rounded">frontend/.env.local</code>{" "}
            from your LinkedIn Developer Portal app.
          </p>
          <div className="text-[11px] text-amber-900">
            Callback URL to register in LinkedIn Developer Portal:{" "}
            <code className="bg-white border border-amber-200 px-1.5 py-0.5 rounded font-mono">
              {status.redirectUri}
            </code>
          </div>
        </div>
      )}

      {/* Profile, Permissions & Honest Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Authorized Account Profile */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Authorized Profile & Token Vault
              </h3>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                status?.connected
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-slate-100 text-slate-600 border border-slate-200"
              }`}
            >
              {status?.connected ? "Connected" : "Disconnected"}
            </span>
          </div>

          {status?.connected && status.profile ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                {status.profile.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={status.profile.picture}
                    alt={status.profile.name}
                    className="h-11 w-11 rounded-full object-cover border border-slate-300"
                  />
                ) : (
                  <div className="h-11 w-11 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                    {status.profile.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {status.profile.name}
                  </div>
                  <div className="text-slate-500 truncate">
                    {status.profile.email || "Email scope not granted"}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    urn:li:person:{status.profile.sub}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-slate-500">Publishing Mode</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {status.canPublish ? "Publish Approved Ready" : "Draft-Only Mode"}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                  <div className="text-slate-500">Token Storage</div>
                  <div className="font-semibold text-emerald-700 mt-0.5">
                    AES-256-GCM (Backend Only)
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-600 space-y-2">
              <div className="font-medium text-slate-800">No personal LinkedIn profile linked.</div>
              <p>
                We never request or store your LinkedIn password. Authentication happens strictly
                on linkedin.com via OAuth 2.0. You can still generate, edit, and preview drafts
                in <strong>Draft-Only Mode</strong>.
              </p>
            </div>
          )}

          {/* Honest Personal Analytics Scope Note */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Lock className="h-3.5 w-3.5 text-amber-600" />
              Authorized LinkedIn Analytics Policy
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Only authorized OIDC profile fields and verified live post URLs/IDs created from this
              session are shown here. LinkedIn restricts personal feed impressions, clicks, and
              engagement read APIs (<code className="bg-slate-200/70 px-1 rounded">r_member_social</code>)
              to approved partner apps, so <strong>no synthetic LinkedIn metrics are shown</strong>.
            </p>
            <div className="pt-1 text-[11px] font-medium text-slate-700">
              Live Published Posts This Workspace: {publishedDrafts.length}
            </div>
          </div>
        </div>

        {/* LinkedIn Permissions & Approval Requirements */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Granted Scopes & LinkedIn Approval Matrix
            </h3>
            <button
              type="button"
              onClick={() => void loadLinkedInState()}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          <div className="space-y-2">
            {(status?.permissionChecks ?? []).map((perm) => (
              <div
                key={perm.scope}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="font-mono font-semibold text-slate-900">{perm.scope}</code>
                    {perm.requiresLinkedInApproval && (
                      <span className="rounded bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        Requires LinkedIn Product / App Approval
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">{perm.purpose}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                    perm.granted
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {perm.granted ? "Granted" : "Not Granted"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* LinkedIn Draft Generation, Preview & Manual Approval Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Generate Draft Form + Draft Queue */}
        <div className="xl:col-span-5 space-y-5">
          <form
            onSubmit={handleGenerateDraft}
            className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Generate LinkedIn Draft (PulseOps Brand Voice)
                </h3>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                Draft-Only First
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "post", label: "Post", icon: Send },
                  { id: "carousel", label: "Carousel", icon: Layers },
                  { id: "article", label: "Article", icon: FileText },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = postType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPostType(opt.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Topic / Core Insight
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., How OpenTelemetry span diffs catch silent prompt regressions"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Brand Content Pillar
                </label>
                <select
                  value={pillar}
                  onChange={(e) => setPillar(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {brand.contentPillars.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Post Visibility
                </label>
                <select
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as "PUBLIC" | "CONNECTIONS")
                  }
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="PUBLIC">PUBLIC (Anyone)</option>
                  <option value="CONNECTIONS">CONNECTIONS Only</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Objective / Angle
              </label>
              <input
                type="text"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={generating || !topic.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2.5 text-xs font-semibold text-white"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {generating ? "Generating Draft..." : "Generate Draft"}
            </button>
          </form>

          {/* Draft Queue */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Saved LinkedIn Drafts ({drafts.length})
            </h3>
            {drafts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No LinkedIn drafts saved yet. Generate one above to review & approve.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {drafts.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => handleSelectDraft(d)}
                    className={`cursor-pointer rounded-xl border p-3 text-xs transition-colors ${
                      selectedDraft?.id === d.id
                        ? "border-indigo-500 bg-indigo-50/70"
                        : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">{d.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          d.status === "published"
                            ? "bg-emerald-100 text-emerald-800"
                            : d.status === "approved"
                            ? "bg-indigo-100 text-indigo-800"
                            : d.status === "failed"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                      <span>
                        {d.postType.toUpperCase()} • {d.visibility}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteDraft(d.id);
                        }}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label="Delete draft"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Edit, Preview, Approve & Publish */}
        <div className="xl:col-span-7 space-y-5">
          {selectedDraft ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Edit, Preview & Manual Approval Gate
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Status: <strong>{selectedDraft.status.toUpperCase()}</strong>
                </span>
              </div>

              {selectedDraft.hindsightWarning && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                  <strong>Hindsight Offline Notice:</strong> {selectedDraft.hindsightWarning}
                </div>
              )}

              {selectedDraft.lastError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
                  <strong>Last Publish Error:</strong> {selectedDraft.lastError}
                </div>
              )}

              {selectedDraft.status === "published" && selectedDraft.publishedPostUrl && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong>Published on LinkedIn:</strong>{" "}
                    <code className="bg-white px-1 rounded">
                      {selectedDraft.publishedPostId}
                    </code>
                  </div>
                  <a
                    href={selectedDraft.publishedPostUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline"
                  >
                    Open Post <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                  <input
                    type="text"
                    disabled={selectedDraft.status === "published"}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    LinkedIn Post / Article Body
                  </label>
                  <textarea
                    rows={7}
                    disabled={selectedDraft.status === "published"}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-sans leading-relaxed"
                  />
                </div>

                {selectedDraft.postType === "carousel" && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Carousel Slides (one slide per line)
                    </label>
                    <textarea
                      rows={4}
                      disabled={selectedDraft.status === "published"}
                      value={editSlidesText}
                      onChange={(e) => setEditSlidesText(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </div>

              {/* LinkedIn Feed Preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Live LinkedIn Feed Preview
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">
                      {(status?.profile?.name || brand.name).slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        {status?.profile?.name || `${brand.name} (Draft-Only Preview)`}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {visibility} • Powered by {brand.name}
                      </div>
                    </div>
                  </div>
                  {selectedDraft.postType !== "post" && (
                    <div className="text-xs font-bold text-slate-900 pt-1">{editTitle}</div>
                  )}
                  <div className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                    {editContent}
                  </div>
                  {selectedDraft.postType === "carousel" &&
                    editSlidesText.trim().length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                        {editSlidesText
                          .split("\n")
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .map((slide, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg bg-slate-50 border border-slate-200 p-2 text-[11px] text-slate-700"
                            >
                              <strong className="text-indigo-700">Slide {idx + 1}:</strong>{" "}
                              {slide}
                            </div>
                          ))}
                      </div>
                    )}
                </div>
              </div>

              {/* Action Controls: Save Edit -> Manual Approval -> Explicit Approve & Publish */}
              {selectedDraft.status !== "published" && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingDraft}
                      onClick={() => void handleSaveOrApproveDraft("edit")}
                      className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
                    >
                      Save Edits
                    </button>

                    <button
                      type="button"
                      disabled={savingDraft}
                      onClick={() => void handleSaveOrApproveDraft("approve")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      {selectedDraft.status === "approved"
                        ? "Approved ✓"
                        : "Approve Draft Manually"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openChatWithPrompt(`Refine this LinkedIn draft for ${brand.name}:\n${editContent}`)
                      }
                      className="rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3.5 py-2 text-xs font-semibold text-indigo-700"
                    >
                      Refine in AI Chat
                    </button>
                  </div>

                  {/* Strict Manual Publish Confirmation */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                    <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmPublishChecked}
                        onChange={(e) => setConfirmPublishChecked(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-indigo-600"
                      />
                      <span>
                        I have reviewed this exact content and explicitly authorize posting it to my
                        connected personal LinkedIn feed.
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={
                        !status?.connected ||
                        !status?.canPublish ||
                        selectedDraft.status !== "approved" ||
                        !confirmPublishChecked ||
                        publishingId === selectedDraft.id
                      }
                      onClick={() => void handlePublish()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white"
                    >
                      {publishingId === selectedDraft.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Approve & Publish to LinkedIn
                    </button>

                    {!status?.canPublish && (
                      <div className="text-[11px] text-amber-800">
                        Draft-Only Mode: Real publishing is locked until LinkedIn is connected with
                        the <code className="bg-amber-100 px-1 rounded">w_member_social</code> scope.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
              Generate or select a LinkedIn draft on the left to edit, preview, approve, or publish.
            </div>
          )}
        </div>
      </div>

      {/* LinkedIn Integration Testing Panel + Error/Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                LinkedIn Integration Testing Suite
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void handleRunDiagnostics()}
              disabled={runningTests}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white"
            >
              {runningTests ? "Running..." : "Run Live Checks"}
            </button>
          </div>
          {checkedAt && (
            <div className="text-[11px] text-slate-500">
              Last tested: {new Date(checkedAt).toLocaleString()}
            </div>
          )}
          {diagnostics.length === 0 ? (
            <p className="text-xs text-slate-500">
              Click <strong>Run Live Checks</strong> or <strong>Test Connection</strong> to test
              OAuth configuration, session vault, live /v2/userinfo retrieval, and permissions.
            </p>
          ) : (
            <div className="space-y-2">
              {diagnostics.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{c.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        c.status === "pass"
                          ? "bg-emerald-100 text-emerald-800"
                          : c.status === "blocked"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{c.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* LinkedIn & Security Error / Audit Logs */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            LinkedIn OAuth, Publishing & Error Logs
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No LinkedIn events logged yet.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-[11px] font-semibold text-slate-800">
                      {log.action}
                    </code>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        log.status === "success"
                          ? "bg-emerald-100 text-emerald-800"
                          : log.status === "error"
                          ? "bg-rose-100 text-rose-800"
                          : log.status === "blocked"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">{log.detail}</div>
                  <div className="text-[10px] text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
