"use client";

import React, { useState } from "react";
import {
  BrainCircuit,
  Building2,
  Check,
  Loader2,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import type { StoredBrandRecord } from "@/lib/db";
import { BrandProfile } from "@/types/marketing";

export function BrandProfilePage() {
  const { brand, brands, selectBrand, createBrand, updateBrand, removeVoiceRule } =
    useMarketingMemory();
  const [showCreateModal, setShowCreateModal] = useState(false);

  return (
    <div className="space-y-6">
      {/* Brand Switcher & Create Brand Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <Building2 className="h-4 w-4 text-indigo-600" />
          <span className="text-xs font-semibold text-slate-700">Brand Profiles:</span>
          <div className="flex flex-wrap gap-1.5">
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => selectBrand(b.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  b.id === brand.id
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Create New Brand
        </button>
      </div>

      <BrandProfileEditor
        key={brand.id}
        brand={brand}
        onSave={updateBrand}
        onRemoveRule={removeVoiceRule}
      />

      {showCreateModal && (
        <CreateBrandModal
          onClose={() => setShowCreateModal(false)}
          onCreate={createBrand}
        />
      )}
    </div>
  );
}

function BrandProfileEditor({
  brand,
  onSave,
  onRemoveRule,
}: {
  brand: StoredBrandRecord;
  onSave: (next: BrandProfile) => Promise<{ ok: boolean; hindsightError?: string; error?: string }>;
  onRemoveRule: (ruleId: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [draft, setDraft] = useState<BrandProfile>(brand);
  const [newPillar, setNewPillar] = useState("");
  const [newPreferred, setNewPreferred] = useState("");
  const [newBanned, setNewBanned] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim() || !draft.industry.trim() || !draft.mission.trim()) {
      setSaveError("Brand name, industry, and marketing mission are required.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSavedMsg(null);
    const res = await onSave(draft);
    setSaving(false);
    if (res.ok) {
      setSavedMsg(
        res.hindsightError
          ? `Saved to SQLite (Hindsight sync pending: ${res.hindsightError})`
          : "Saved to SQLite & retained in Hindsight!"
      );
      setTimeout(() => setSavedMsg(null), 4000);
    } else {
      setSaveError(res.error ?? "Failed to save brand profile.");
    }
  };

  const addTag = (
    field: "contentPillars" | "preferredTerms" | "bannedWords",
    value: string,
    clear: () => void
  ) => {
    const v = value.trim();
    if (!v || draft[field].includes(v)) return;
    setDraft({ ...draft, [field]: [...draft[field], v] });
    clear();
  };

  const removeTag = (
    field: "contentPillars" | "preferredTerms" | "bannedWords",
    value: string
  ) => {
    setDraft({ ...draft, [field]: draft[field].filter((item) => item !== value) });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white border border-slate-200 p-6 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Brand Identity & Voice Memory</h2>
            <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-mono text-indigo-700">
              {draft.hindsightBankId}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Changes saved here persist in SQLite and are immediately retained into Hindsight so every strategy and post adapts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {saveError && (
            <span className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl">
              {saveError}
            </span>
          )}
          {savedMsg && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
              <Check className="h-3.5 w-3.5" />
              {savedMsg}
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <BrainCircuit className="h-4 w-4" />
            )}
            {saving ? "Saving..." : "Save & Sync to Hindsight"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">Company & Positioning</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Brand Name *
                </label>
                <input
                  type="text"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Industry *
                </label>
                <input
                  type="text"
                  required
                  value={draft.industry}
                  onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tagline
              </label>
              <input
                type="text"
                value={draft.tagline}
                onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Core Marketing Mission *
              </label>
              <textarea
                rows={3}
                required
                value={draft.mission}
                onChange={(e) => setDraft({ ...draft, mission: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Content Pillars</h3>
              <p className="text-xs text-slate-500">
                Used by Hindsight gap detection to spot under-indexed themes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {draft.contentPillars.map((pillar) => (
                <span
                  key={pillar}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-medium text-indigo-800"
                >
                  {pillar}
                  <button
                    type="button"
                    onClick={() => removeTag("contentPillars", pillar)}
                    className="text-indigo-500 hover:text-indigo-900"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newPillar}
                onChange={(e) => setNewPillar(e.target.value)}
                placeholder="Add new content pillar..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addTag("contentPillars", newPillar, () => setNewPillar(""))}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">Target Audience Segments</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {draft.audienceSegments.map((seg) => (
                <div key={seg.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-sm font-semibold text-slate-900">{seg.name}</div>
                  <div className="text-xs text-indigo-600 font-medium">{seg.role}</div>
                  <ul className="mt-2.5 space-y-1">
                    {seg.painPoints.map((p) => (
                      <li key={p} className="text-xs text-slate-600 flex items-start gap-1.5">
                        <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {seg.preferredFormats.map((f) => (
                      <span
                        key={f}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">Brand Voice Calibration</h3>

            {[
              {
                key: "technicalVsAccessible" as const,
                left: "Accessible",
                right: "Deeply Technical",
              },
              { key: "boldVsMeasured" as const, left: "Measured", right: "Contrarian / Bold" },
              { key: "storyVsData" as const, left: "Narrative", right: "Data & Metrics" },
              { key: "conciseVsDetailed" as const, left: "Detailed", right: "Ultra-Concise" },
            ].map((slider) => (
              <div key={slider.key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">{slider.left}</span>
                  <span className="font-semibold text-indigo-700 tabular-nums">
                    {draft.tone[slider.key]}% {slider.right}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.tone[slider.key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tone: { ...draft.tone, [slider.key]: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-500" />
              <h3 className="text-sm font-semibold text-slate-900">Vocabulary & Taboo Guardrails</h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Preferred Domain Terms
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {draft.preferredTerms.map((term) => (
                  <span
                    key={term}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs text-emerald-800"
                  >
                    {term}
                    <button
                      type="button"
                      onClick={() => removeTag("preferredTerms", term)}
                      className="text-emerald-600 hover:text-emerald-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPreferred}
                  onChange={(e) => setNewPreferred(e.target.value)}
                  placeholder="Add preferred term..."
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addTag("preferredTerms", newPreferred, () => setNewPreferred(""))}
                  className="rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Banned Words & Hype Phrases
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {draft.bannedWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-xs text-rose-700"
                  >
                    {word}
                    <button
                      type="button"
                      onClick={() => removeTag("bannedWords", word)}
                      className="text-rose-500 hover:text-rose-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newBanned}
                  onChange={(e) => setNewBanned(e.target.value)}
                  placeholder="Add banned word or emoji..."
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addTag("bannedWords", newBanned, () => setNewBanned(""))}
                  className="rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 border border-indigo-200 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-indigo-950">
                  Learned Brand Voice Rules (Hindsight)
                </h3>
              </div>
              <span className="text-xs font-semibold text-indigo-700">
                {brand.learnedVoiceRules.length} rules
              </span>
            </div>
            <div className="space-y-2.5">
              {brand.learnedVoiceRules.map((vr) => (
                <div
                  key={vr.id}
                  className="rounded-xl bg-white/90 border border-indigo-100 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium text-slate-900">{vr.rule}</div>
                    <button
                      type="button"
                      onClick={() => void onRemoveRule(vr.id)}
                      title="Remove outdated or contradictory rule"
                      className="text-slate-400 hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{vr.source}</span>
                    <span className="font-semibold text-indigo-600">
                      {Math.round(vr.confidence * 100)}% conf
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}

function CreateBrandModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (
    input: Omit<BrandProfile, "hindsightBankId" | "updatedAt"> & { hindsightBankId?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [tagline, setTagline] = useState("");
  const [mission, setMission] = useState("");
  const [pillars, setPillars] = useState("Product Architecture, Customer Proof, Industry Insights");
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !industry.trim() || !mission.trim()) {
      setErr("Brand name, industry, and mission are required.");
      return;
    }
    setCreating(true);
    setErr(null);
    const res = await onCreate({
      name: name.trim(),
      industry: industry.trim(),
      tagline: tagline.trim() || `${name.trim()} — Growth Marketing`,
      website: "https://example.com",
      mission: mission.trim(),
      contentPillars: pillars
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      audienceSegments: [
        {
          id: `seg-${Date.now()}`,
          name: "Target Buyers",
          role: "Decision Maker",
          painPoints: ["Inefficient manual workflows", "Lack of measurable ROI"],
          preferredFormats: ["Carousel", "Case Study"],
        },
      ],
      tone: {
        technicalVsAccessible: 65,
        boldVsMeasured: 60,
        storyVsData: 75,
        conciseVsDetailed: 70,
      },
      preferredTerms: [],
      bannedWords: ["synergy", "game-changer"],
      learnedVoiceRules: [],
    });
    setCreating(false);
    if (res.ok) {
      onClose();
    } else {
      setErr(res.error ?? "Failed to create brand.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Create New Brand Profile</h3>
            <p className="text-xs text-slate-500">
              Creates a dedicated brand profile in SQLite and provisions an isolated Hindsight bank.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Brand Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Acme Analytics"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Industry *</label>
              <input
                required
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="e.g., B2B SaaS"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Short positioning statement..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Marketing Mission *
            </label>
            <textarea
              rows={2}
              required
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              placeholder="Who you help and what outcomes you deliver..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Content Pillars (comma-separated)
            </label>
            <input
              value={pillars}
              onChange={(e) => setPillars(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          {err && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
              {err}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              {creating ? "Creating..." : "Create Brand"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
