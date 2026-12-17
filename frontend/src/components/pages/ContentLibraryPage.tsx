"use client";

import React, { useMemo, useState } from "react";
import {
  BrainCircuit,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import { ContentFormat, PerformanceTier, Platform, PublishedContent } from "@/types/marketing";
import { PlatformBadge, TierBadge } from "@/components/ui/Badges";

export function ContentLibraryPage() {
  const {
    contents,
    brand,
    addContent,
    updateContent,
    deleteContent,
    openChatWithPrompt,
  } = useMarketingMemory();
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState<Platform | "All">("All");
  const [tierFilter, setTierFilter] = useState<PerformanceTier | "All">("All");
  const [selectedPost, setSelectedPost] = useState<PublishedContent | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPost, setEditingPost] = useState<PublishedContent | null>(null);
  const [confirmDeletePost, setConfirmDeletePost] = useState<PublishedContent | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Add form state
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [platform, setPlatform] = useState<Platform>("LinkedIn");
  const [format, setFormat] = useState<ContentFormat>("Carousel");
  const [pillar, setPillar] = useState(brand.contentPillars[0] ?? "Agent Reliability & Eval");
  const [impressions, setImpressions] = useState(12500);
  const [likes, setLikes] = useState(380);
  const [comments, setComments] = useState(42);
  const [shares, setShares] = useState(55);
  const [clicks, setClicks] = useState(290);
  const [takeaway, setTakeaway] = useState("");

  const filtered = useMemo(() => {
    return contents.filter((c) => {
      const matchesSearch =
        c.title.toLowerCase().includes(search.toLowerCase()) ||
        c.pillar.toLowerCase().includes(search.toLowerCase()) ||
        c.body.toLowerCase().includes(search.toLowerCase());
      const matchesPlatform = platformFilter === "All" || c.platform === platformFilter;
      const matchesTier = tierFilter === "All" || c.performanceTier === tierFilter;
      return matchesSearch && matchesPlatform && matchesTier;
    });
  }, [contents, search, platformFilter, tierFilter]);

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const openEditModal = (post: PublishedContent) => {
    setEditingPost(post);
    setTitle(post.title);
    setBody(post.body);
    setPlatform(post.platform);
    setFormat(post.format);
    setPillar(post.pillar);
    setImpressions(post.impressions);
    setLikes(post.likes);
    setComments(post.comments);
    setShares(post.shares);
    setClicks(post.clicks);
    setTakeaway(post.keyTakeaway);
    setModalError(null);
    setShowAddModal(true);
  };

  const resetFormFields = () => {
    setEditingPost(null);
    setTitle("");
    setBody("");
    setTakeaway("");
    setModalError(null);
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    setModalError(null);

    if (editingPost) {
      const res = await updateContent(editingPost.id, {
        title: title.trim(),
        body: body.trim(),
        platform,
        format,
        pillar,
        impressions: Number(impressions),
        likes: Number(likes),
        comments: Number(comments),
        shares: Number(shares),
        clicks: Number(clicks),
        keyTakeaway: takeaway.trim() || editingPost.keyTakeaway,
      });
      setSaving(false);
      if (!res.ok) {
        setModalError(res.error ?? "Failed to update content item.");
        return;
      }
      resetFormFields();
      setShowAddModal(false);
      return;
    }

    const res = await addContent({
      title: title.trim(),
      body: body.trim(),
      platform,
      format,
      pillar,
      publishedAt: new Date().toISOString().slice(0, 10),
      impressions: Number(impressions),
      likes: Number(likes),
      comments: Number(comments),
      shares: Number(shares),
      clicks: Number(clicks),
      keyTakeaway:
        takeaway.trim() || "Logged manually and retained into Hindsight performance memory.",
    });
    setSaving(false);
    if (!res.ok) {
      setModalError(res.error ?? "Failed to retain published content to Hindsight.");
      return;
    }
    resetFormFields();
    setShowAddModal(false);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeletePost || deleting) return;
    setDeleting(true);
    const res = await deleteContent(confirmDeletePost.id);
    setDeleting(false);
    if (res.ok) {
      if (selectedPost?.id === confirmDeletePost.id) {
        setSelectedPost(null);
      }
      setConfirmDeletePost(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search titles, pillars, or copy..."
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as Platform | "All")}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:border-indigo-500 focus:outline-none"
          >
            <option value="All">All Platforms</option>
            <option value="LinkedIn">LinkedIn</option>
            <option value="Instagram">Instagram</option>
            <option value="X">X</option>
            <option value="Facebook">Facebook</option>
            <option value="Blog">Blog</option>
            <option value="Newsletter">Newsletter</option>
          </select>

          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as PerformanceTier | "All")}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:border-indigo-500 focus:outline-none"
          >
            <option value="All">All Performance Tiers</option>
            <option value="High">High ROI</option>
            <option value="Medium">Medium ROI</option>
            <option value="Low">Low ROI</option>
          </select>
        </div>

        <button
          onClick={() => {
            resetFormFields();
            setShowAddModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
        >
          <Plus className="h-4 w-4" />
          Log Published Content
        </button>
      </div>

      {/* Content Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5">Content Piece</th>
                <th className="py-3.5 px-4">Channel & Format</th>
                <th className="py-3.5 px-4">Pillar</th>
                <th className="py-3.5 px-4 text-right">Impressions</th>
                <th className="py-3.5 px-4 text-right">Engagement</th>
                <th className="py-3.5 px-4">ROI Tier</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => setSelectedPost(item)}
                  className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                >
                  <td className="py-4 px-5 max-w-md">
                    <div className="font-semibold text-slate-900 line-clamp-1">{item.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{item.body}</div>
                  </td>
                  <td className="py-4 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <PlatformBadge platform={item.platform} />
                      <span className="text-xs text-slate-600">{item.format}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{item.publishedAt}</div>
                  </td>
                  <td className="py-4 px-4 whitespace-nowrap">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {item.pillar}
                    </span>
                  </td>
                  <td className="py-4 px-4 text-right font-medium text-slate-800 tabular-nums">
                    {item.impressions.toLocaleString()}
                  </td>
                  <td className="py-4 px-4 text-right font-semibold text-slate-900 tabular-nums">
                    {item.engagementRate}%
                  </td>
                  <td className="py-4 px-4 whitespace-nowrap">
                    <TierBadge tier={item.performanceTier} />
                  </td>
                  <td className="py-4 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(item);
                        }}
                        title="Edit content"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeletePost(item);
                        }}
                        title="Delete content"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openChatWithPrompt(
                            `Repurpose our ${item.platform} piece "${item.title}" into an X thread and LinkedIn post.`
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Repurpose
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    No published content matches your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Content Detail Drawer */}
      {selectedPost && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 shadow-xl flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <PlatformBadge platform={selectedPost.platform} />
                  <TierBadge tier={selectedPost.performanceTier} />
                </div>
                <button
                  onClick={() => setSelectedPost(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900">{selectedPost.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedPost.pillar} • {selectedPost.format} • Published {selectedPost.publishedAt}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {selectedPost.body}
              </div>

              <div className="grid grid-cols-5 gap-2 text-center">
                {[
                  { label: "Impr.", val: selectedPost.impressions.toLocaleString() },
                  { label: "Likes", val: selectedPost.likes },
                  { label: "Comments", val: selectedPost.comments },
                  { label: "Shares", val: selectedPost.shares },
                  { label: "Eng %", val: `${selectedPost.engagementRate}%` },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-slate-200 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400 font-semibold">{m.label}</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{m.val}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
                  <BrainCircuit className="h-4 w-4" />
                  Hindsight Memory Takeaway
                </div>
                <p className="mt-1.5 text-xs text-indigo-950 leading-relaxed">
                  {selectedPost.keyTakeaway}
                </p>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 mt-6 flex flex-wrap gap-2.5">
              <button
                onClick={() => {
                  const target = selectedPost;
                  setSelectedPost(null);
                  openEditModal(target);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                onClick={() => setConfirmDeletePost(selectedPost)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
              <button
                onClick={() => {
                  const titleToSend = selectedPost.title;
                  setSelectedPost(null);
                  openChatWithPrompt(`Create a follow-up post building on "${titleToSend}"`);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-xs font-semibold text-white"
              >
                <MessageSquareText className="h-4 w-4" />
                Draft Follow-up in AI Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Log New Published Content Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingPost
                    ? "Edit Published Content & Metrics"
                    : "Log Published Content & Metrics"}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingPost
                    ? "Recalculates engagement rate and ROI tier automatically."
                    : "Automatically calculates ROI tier and retains learnings to Hindsight."}
                </p>
              </div>
              <button
                onClick={() => {
                  resetFormFields();
                  setShowAddModal(false);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveContent} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title / Hook</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., How we reduced tool-calling timeouts by 80%"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Platform</label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as Platform)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Instagram">Instagram</option>
                    <option value="X">X</option>
                    <option value="Facebook">Facebook</option>
                    <option value="Blog">Blog</option>
                    <option value="Newsletter">Newsletter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Format</label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as ContentFormat)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="Carousel">Carousel</option>
                    <option value="Thread">Thread</option>
                    <option value="Deep Dive">Deep Dive</option>
                    <option value="Case Study">Case Study</option>
                    <option value="Short Post">Short Post</option>
                    <option value="Product Update">Product Update</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pillar</label>
                  <select
                    value={pillar}
                    onChange={(e) => setPillar(e.target.value)}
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

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Post Body</label>
                <textarea
                  required
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Paste the published copy or summary..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-5 gap-2">
                {[
                  { label: "Impressions", val: impressions, set: setImpressions },
                  { label: "Likes", val: likes, set: setLikes },
                  { label: "Comments", val: comments, set: setComments },
                  { label: "Shares", val: shares, set: setShares },
                  { label: "Clicks", val: clicks, set: setClicks },
                ].map((num) => (
                  <div key={num.label}>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      {num.label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={num.val}
                      onChange={(e) => num.set(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Key Performance Takeaway (Optional)
                </label>
                <input
                  value={takeaway}
                  onChange={(e) => setTakeaway(e.target.value)}
                  placeholder="e.g., Code snippet screenshot drove 2x comments"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {modalError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
                >
                  <BrainCircuit className="h-3.5 w-3.5" />
                  {saving
                    ? "Saving..."
                    : editingPost
                    ? "Update Content Record"
                    : "Save & Retain to Hindsight"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDeletePost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Delete Content Piece?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will permanently remove <strong>&ldquo;{confirmDeletePost.title}&rdquo;</strong>{" "}
              ({confirmDeletePost.platform} • {confirmDeletePost.engagementRate}% eng) from your
              SQLite content library.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePost(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
