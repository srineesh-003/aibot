"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Building2,
  CalendarDays,
  CheckCircle2,
  Compass,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Menu,
  MessageSquareText,
  Moon,
  RefreshCw,
  RotateCcw,
  Server,
  Share2,
  Sparkles,
  Sun,
  UploadCloud,
  X,
} from "lucide-react";
import {
  NavPage,
  ServerConfigSummary,
  useMarketingMemory,
} from "@/context/MarketingMemoryContext";
import type { StoredBrandRecord } from "@/lib/db";
import {
  HindsightHealthStatus,
  LearningMetricPoint,
} from "@/types/marketing";

const NAV_ITEMS: {
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}[] = [
  { id: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { id: "brand", label: "Brand Profile", icon: Building2 },
  { id: "library", label: "Content Library", icon: BookOpen },
  { id: "strategy", label: "Content Strategy", icon: Compass },
  { id: "social", label: "Social Media Studio", icon: Megaphone, badge: "New" },
  { id: "linkedin", label: "LinkedIn Studio & Test", icon: Share2, badge: "OAuth" },
  { id: "calendar", label: "Content Calendar", icon: CalendarDays },
  { id: "analytics", label: "Performance Analytics", icon: BarChart3 },
  { id: "chat", label: "AI Marketing Chat", icon: MessageSquareText, badge: "Live" },
  { id: "memory", label: "Memory Insights", icon: BrainCircuit },
];

interface SidebarContentProps {
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  onCloseMobile: () => void;
  brands: StoredBrandRecord[];
  brand: StoredBrandRecord;
  onSelectBrand: (id: string) => void;
  hindsightHealth: HindsightHealthStatus;
  currentPoint?: LearningMetricPoint;
  onOpenStatus: () => void;
}

function SidebarContent({
  activePage,
  setActivePage,
  onCloseMobile,
  brands,
  brand,
  onSelectBrand,
  hindsightHealth,
  currentPoint,
  onOpenStatus,
}: SidebarContentProps) {
  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <BrainCircuit className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">
              Marketing Memory
            </div>
            <div className="text-[11px] font-medium text-indigo-300">
              Official Hindsight SDK
            </div>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Brand Switcher & Hindsight Status Pill */}
      <div className="px-4 pt-4 pb-2">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Active Brand
            </span>
            {hindsightHealth.connectionState === "reconnecting" || hindsightHealth.checking ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-indigo-300 font-medium">
                <Loader2 className="h-3 w-3 animate-spin" />
                Reconnecting
              </span>
            ) : hindsightHealth.connectionState === "connected" ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Connected
              </span>
            ) : hindsightHealth.connectionState === "degraded" ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                Degraded
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] text-rose-400 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                Disconnected
              </span>
            )}
          </div>

          {brands.length > 1 ? (
            <select
              value={brand.id}
              onChange={(e) => onSelectBrand(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs font-semibold text-white"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-sm font-semibold text-white truncate">{brand.name}</div>
          )}

          <div className="text-[11px] text-slate-400 font-mono truncate">
            {brand.hindsightBankId}
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 px-3 py-3 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActivePage(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`h-4 w-4 ${isActive ? "text-white" : "text-slate-400"}`} />
                {item.label}
              </span>
              {item.badge && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-md ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-indigo-500/20 text-indigo-300"
                  }`}
                >
                  {item.badge}
                </span>
              )}
              {item.id === "memory" && (
                <span className="text-[11px] font-mono text-slate-400">
                  {hindsightHealth.totalMemories}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Memory Health Footer */}
      <div className="p-4 border-t border-slate-800/80 space-y-3">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400 font-medium">Voice Alignment</span>
            <span
              className={`font-semibold tabular-nums ${
                hindsightHealth.connected ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {hindsightHealth.connected
                ? `${currentPoint?.voiceAlignment ?? 0}%`
                : "Offline"}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-500"
              style={{
                width: `${hindsightHealth.connected ? currentPoint?.voiceAlignment ?? 0 : 0}%`,
              }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {hindsightHealth.connected ? `${hindsightHealth.totalMemories} memories` : "0 live memories"}
            </span>
            <span>
              {hindsightHealth.connected ? `${hindsightHealth.totalDirectives} directives` : "0 directives"}
            </span>
          </div>
        </div>

        <button
          onClick={onOpenStatus}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-900 hover:text-white transition-colors"
        >
          <Server className="h-3.5 w-3.5" />
          Server Environment Status
        </button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    initialLoading,
    activePage,
    setActivePage,
    theme,
    toggleTheme,
    brands,
    brand,
    selectBrand,
    learningCurve,
    hindsightHealth,
    serverConfig,
    refreshHindsight,
    bootstrapSampleToHindsight,
    resetDemoDatabaseAction,
    bootstrapping,
    lastActionError,
    clearLastActionError,
  } = useMarketingMemory();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);

  const currentPoint = learningCurve[learningCurve.length - 1];
  const currentTitle = NAV_ITEMS.find((n) => n.id === activePage)?.label ?? "Dashboard";

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-68 lg:shrink-0 sticky top-0 h-screen">
        <SidebarContent
          activePage={activePage}
          setActivePage={setActivePage}
          onCloseMobile={() => setMobileOpen(false)}
          brands={brands}
          brand={brand}
          onSelectBrand={selectBrand}
          hindsightHealth={hindsightHealth}
          currentPoint={currentPoint}
          onOpenStatus={() => setShowStatusModal(true)}
        />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            <SidebarContent
              activePage={activePage}
              setActivePage={setActivePage}
              onCloseMobile={() => setMobileOpen(false)}
              brands={brands}
              brand={brand}
              onSelectBrand={selectBrand}
              hindsightHealth={hindsightHealth}
              currentPoint={currentPoint}
              onOpenStatus={() => {
                setMobileOpen(false);
                setShowStatusModal(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                {currentTitle}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">
                {brand.name} • SQLite + Hindsight{" "}
                {hindsightHealth.connected ? `v${hindsightHealth.version ?? "live"}` : "(Offline)"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "Light Professional" : "Dark Enterprise"} theme`}
              aria-label="Toggle Light/Dark Theme"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-violet-600" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            {hindsightHealth.connected && hindsightHealth.totalMemories === 0 && (
              <button
                onClick={() => void bootstrapSampleToHindsight()}
                disabled={bootstrapping}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                {bootstrapping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="h-3.5 w-3.5" />
                )}
                Sync Brand & History to Hindsight
              </button>
            )}

            <button
              onClick={() => setShowStatusModal(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                hindsightHealth.connectionState === "connected"
                  ? "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                  : hindsightHealth.connectionState === "degraded"
                  ? "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                  : hindsightHealth.connectionState === "reconnecting"
                  ? "bg-slate-100 border-slate-300 text-slate-700"
                  : "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100"
              }`}
            >
              {hindsightHealth.connectionState === "reconnecting" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BrainCircuit className="h-3.5 w-3.5" />
              )}
              {hindsightHealth.connectionState === "connected"
                ? `${hindsightHealth.totalMemories} Live Memories`
                : hindsightHealth.connectionState === "degraded"
                ? "Hindsight Degraded"
                : hindsightHealth.connectionState === "reconnecting"
                ? "Reconnecting..."
                : "Hindsight Offline"}
            </button>

            <button
              onClick={() => setActivePage("chat")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ask Strategy Agent
            </button>
          </div>
        </header>

        {/* Compact Connection Status Banner */}
        {hindsightHealth.connectionState === "reconnecting" && (
          <div className="bg-indigo-50 border-b border-indigo-200 px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-3 text-xs text-indigo-900">
            <div className="flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 shrink-0" />
              <span>
                Checking Hindsight endpoint{" "}
                <code className="bg-white/70 px-1 rounded font-mono">{hindsightHealth.baseUrl}</code>…
              </span>
            </div>
          </div>
        )}

        {!hindsightHealth.checking && !hindsightHealth.connected && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs text-amber-900 min-w-0">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <div className="truncate sm:whitespace-normal">
                <span className="font-semibold">
                  {hindsightHealth.connectionState === "degraded"
                    ? `Hindsight degraded at ${hindsightHealth.baseUrl}`
                    : `Hindsight offline (${hindsightHealth.baseUrl})`}
                  :
                </span>{" "}
                {hindsightHealth.error || "Configure HINDSIGHT_API_URL and HINDSIGHT_API_KEY."}{" "}
                <span className="font-medium">SQLite offline fallback active.</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => void refreshHindsight()}
                disabled={hindsightHealth.checking}
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
              <button
                onClick={() => setShowStatusModal(true)}
                className="rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-xs font-semibold text-white"
              >
                Env Status
              </button>
            </div>
          </div>
        )}

        {lastActionError && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{lastActionError}</span>
            </div>
            <button
              onClick={clearLastActionError}
              className="text-rose-700 hover:text-rose-900 font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {initialLoading ? (
            <div className="flex items-center justify-center py-24 text-sm text-slate-500 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              Loading workspace from SQLite & Hindsight...
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Read-Only Server Environment Status Modal (Never exposes API keys!) */}
      {showStatusModal && (
        <ServerStatusModal
          serverConfig={serverConfig}
          hindsightHealth={hindsightHealth}
          bootstrapping={bootstrapping}
          onBootstrap={() => void bootstrapSampleToHindsight()}
          onResetDemo={() => void resetDemoDatabaseAction()}
          onRetry={() => void refreshHindsight()}
          onClose={() => setShowStatusModal(false)}
        />
      )}
    </div>
  );
}

function ServerStatusModal({
  serverConfig,
  hindsightHealth,
  bootstrapping,
  onBootstrap,
  onResetDemo,
  onRetry,
  onClose,
}: {
  serverConfig: ServerConfigSummary;
  hindsightHealth: HindsightHealthStatus;
  bootstrapping: boolean;
  onBootstrap: () => void;
  onResetDemo: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Server Environment & Persistence Status
            </h3>
            <p className="text-xs text-slate-500">
              API keys are loaded strictly from server-side <code className="bg-slate-100 px-1 rounded">.env.local</code> and are never exposed to the browser.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
            <span className="font-semibold text-slate-700">Deployment Runtime</span>
            <span className="font-mono text-slate-900">
              {serverConfig.isVercelRuntime ? "Vercel Serverless" : "Node.js App Server"}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">Hindsight Server URL</span>
            <span className="font-mono text-slate-900 truncate">{serverConfig.hindsightBaseUrl}</span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
            <span className="font-semibold text-slate-700">Connection State</span>
            {hindsightHealth.connectionState === "reconnecting" ? (
              <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Reconnecting...
              </span>
            ) : hindsightHealth.connectionState === "connected" ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected (v{hindsightHealth.version ?? "live"})
              </span>
            ) : hindsightHealth.connectionState === "degraded" ? (
              <span className="font-semibold text-amber-700">Degraded (Auth Key Required)</span>
            ) : (
              <span className="font-semibold text-rose-700">Disconnected / Offline</span>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
            <span className="font-semibold text-slate-700">HINDSIGHT_API_KEY</span>
            <span className="font-mono text-slate-800">
              {serverConfig.hasHindsightApiKey ? "Configured (server-only)" : "Not set"}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
            <span className="font-semibold text-slate-700">LLM Provider (server env)</span>
            <span className="font-mono text-indigo-700">
              {serverConfig.llmProvider} ({serverConfig.llmModel})
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
            <span className="font-semibold text-slate-700">SQLite App Database</span>
            <span className="font-semibold text-emerald-700">
              {serverConfig.isVercelRuntime
                ? "Active (/tmp ephemeral fallback)"
                : "Active (data/marketing_memory.db)"}
            </span>
          </div>

          {hindsightHealth.error && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
              <strong>Diagnostic:</strong> {hindsightHealth.error}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo DB
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Re-check
            </button>
          </div>

          {hindsightHealth.connected && (
            <button
              type="button"
              onClick={onBootstrap}
              disabled={bootstrapping}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              {bootstrapping ? "Syncing..." : "Sync Brand to Hindsight"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
