"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { StoredBrandRecord } from "@/lib/db";
import {
  BrandProfile,
  CalendarCadence,
  CalendarItem,
  ChatMessage,
  ContentFormat,
  ContentGap,
  ContentStrategy,
  HindsightConnectionState,
  HindsightDirectiveItem,
  HindsightHealthStatus,
  HindsightLiveMemoryItem,
  JudgeDemoStepResult,
  LearningMetricPoint,
  MarketingRecommendation,
  PerformanceIntelligenceReport,
  Platform,
  PublishedContent,
  RecentRetrievalEvent,
  RetrievedHindsightMemory,
  SocialFeedbackRating,
  SocialGenerationResult,
  SocialGenerationTarget,
  ThemeMode,
} from "@/types/marketing";

export type NavPage =
  | "overview"
  | "brand"
  | "library"
  | "strategy"
  | "social"
  | "linkedin"
  | "calendar"
  | "analytics"
  | "chat"
  | "memory";

export interface ServerConfigSummary {
  hindsightBaseUrl: string;
  hasHindsightApiKey: boolean;
  isVercelRuntime?: boolean;
  llmProvider: string;
  llmModel: string;
}

const EMPTY_BRAND: StoredBrandRecord = {
  id: "loading",
  name: "Loading Brand...",
  tagline: "",
  industry: "",
  website: "",
  mission: "",
  hindsightBankId: "marketing-memory-pulseops",
  contentPillars: [],
  audienceSegments: [],
  tone: {
    technicalVsAccessible: 50,
    boldVsMeasured: 50,
    storyVsData: 50,
    conciseVsDetailed: 50,
  },
  preferredTerms: [],
  bannedWords: [],
  learnedVoiceRules: [],
  updatedAt: "",
};

interface MarketingContextValue {
  initialLoading: boolean;
  brands: StoredBrandRecord[];
  brand: StoredBrandRecord;
  selectBrand: (brandId: string) => void;
  contents: PublishedContent[];
  gaps: ContentGap[];
  recommendations: MarketingRecommendation[];
  strategies: ContentStrategy[];
  calendar: CalendarItem[];
  learningCurve: LearningMetricPoint[];
  chatMessages: ChatMessage[];
  socialGenerations: SocialGenerationResult[];
  analyticsReport: PerformanceIntelligenceReport | null;
  recentRetrievals: RecentRetrievalEvent[];
  serverConfig: ServerConfigSummary;
  hindsightHealth: HindsightHealthStatus;
  liveMemories: HindsightLiveMemoryItem[];
  liveDirectives: HindsightDirectiveItem[];
  memoriesLoading: boolean;
  memoriesError: string | null;
  lastActionError: string | null;
  clearLastActionError: () => void;
  chatLoading: boolean;
  strategyLoading: boolean;
  socialLoading: boolean;
  analyticsLoading: boolean;
  calendarLoading: boolean;
  calendarPlanSummary: string | null;
  calendarHindsightOffline: boolean;
  calendarRetrievedMemories: RetrievedHindsightMemory[];
  bootstrapping: boolean;
  refreshAll: () => Promise<void>;
  refreshHindsight: () => Promise<void>;
  bootstrapSampleToHindsight: () => Promise<{ ok: boolean; error?: string }>;
  resetDemoDatabaseAction: () => Promise<void>;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  chatPrefill: string;
  setChatPrefill: (text: string) => void;
  openChatWithPrompt: (prompt: string) => void;
  createBrand: (
    input: Omit<BrandProfile, "hindsightBankId" | "updatedAt"> & { hindsightBankId?: string }
  ) => Promise<{ ok: boolean; brand?: StoredBrandRecord; hindsightError?: string; error?: string }>;
  updateBrand: (
    next: BrandProfile
  ) => Promise<{ ok: boolean; hindsightError?: string; error?: string }>;
  addContent: (
    item: Omit<PublishedContent, "id" | "engagementRate" | "performanceTier" | "ingestedToMemory">
  ) => Promise<{ ok: boolean; hindsightError?: string; error?: string }>;
  updateContent: (
    id: string,
    patch: Partial<PublishedContent>
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteContent: (id: string) => Promise<{ ok: boolean; error?: string }>;
  removeVoiceRule: (ruleId: string) => Promise<{ ok: boolean; error?: string }>;
  uploadContentBatch: (
    items: Array<
      Omit<PublishedContent, "id" | "engagementRate" | "performanceTier" | "ingestedToMemory">
    >
  ) => Promise<{ ok: boolean; addedCount: number; error?: string }>;
  analyzePerformanceWithHindsight: () => Promise<{
    ok: boolean;
    report?: PerformanceIntelligenceReport;
    error?: string;
  }>;
  logStrategyOutcome: (outcome: {
    title: string;
    worked: boolean;
    platform: Platform;
    pillar: string;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateMemoryDocument: (params: {
    documentId: string;
    content: string;
    context?: string;
    tags?: string[];
  }) => Promise<{ ok: boolean; error?: string }>;
  applyRecommendation: (recId: string) => Promise<void>;
  generateStrategy: (
    goal: string,
    timeframeWeeks: number,
    platforms: Platform[]
  ) => Promise<ContentStrategy | null>;
  addPlayToCalendar: (strategyId: string, playId: string, date?: string) => Promise<void>;
  addCalendarItem: (
    item: Omit<CalendarItem, "id" | "contentIdea" | "targetAudience" | "marketingObjective"> & {
      contentIdea?: string;
      targetAudience?: string;
      marketingObjective?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateCalendarItem: (id: string, patch: Partial<CalendarItem>) => Promise<{ ok: boolean; error?: string }>;
  deleteCalendarItem: (id: string) => Promise<{ ok: boolean; error?: string }>;
  generateAiCalendarPlan: (params: {
    cadence: CalendarCadence;
    platforms: Platform[];
    marketingObjective: string;
    formats: ContentFormat[];
    startDate: string;
    replaceExistingPlanned?: boolean;
  }) => Promise<{ ok: boolean; count?: number; hindsightOffline?: boolean; hindsightWarning?: string; error?: string }>;
  regenerateCalendarEntry: (
    itemId: string,
    instruction?: string
  ) => Promise<{ ok: boolean; item?: CalendarItem; error?: string }>;
  saveCalendarPreferenceFeedback: (
    preference: string
  ) => Promise<{ ok: boolean; directiveCreated?: string; hindsightOffline?: boolean; hindsightWarning?: string; error?: string }>;
  sendChatMessage: (
    text: string,
    options?: { platform?: Platform; format?: ContentFormat }
  ) => Promise<void>;
  submitChatFeedback: (
    messageId: string,
    action: "approved" | "edited" | "rejected",
    editedContent?: string,
    note?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  generateSocialContent: (params: {
    target: SocialGenerationTarget;
    topic: string;
    targetAudience: string;
    objective: string;
  }) => Promise<{ ok: boolean; generation?: SocialGenerationResult; error?: string }>;
  submitSocialFeedback: (params: {
    generationId: string;
    rating: SocialFeedbackRating;
    note?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  runRecallSearch: (
    query: string,
    tags?: string[]
  ) => Promise<{ ok: boolean; memories: RetrievedHindsightMemory[]; error?: string }>;
  runReflectQuery: (
    query: string
  ) => Promise<{ ok: boolean; text?: string; basedOn?: unknown; error?: string }>;
  runJudgeDemoStep: (params: {
    demoBankId: string;
    step: 1 | 2 | 3 | 4;
    prompt?: string;
    brandVoiceAndAudience?: string;
    feedback?: string;
  }) => Promise<{ ok: boolean; result?: JudgeDemoStepResult; error?: string }>;
}

const MarketingMemoryContext = createContext<MarketingContextValue | null>(null);

function computeEditDistancePct(a: string, b: string): number {
  const wordsA = a.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const wordsB = b.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (wordsA.length === 0 && wordsB.length === 0) return 0;
  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  let shared = 0;
  setA.forEach((w) => {
    if (setB.has(w)) shared += 1;
  });
  const total = Math.max(setA.size, setB.size, 1);
  return Math.min(95, Math.max(4, Math.round(((total - shared) / total) * 100)));
}

export function MarketingMemoryProvider({ children }: { children: React.ReactNode }) {
  const [initialLoading, setInitialLoading] = useState(true);
  const [activeBrandId, setActiveBrandId] = useState<string | undefined>(undefined);
  const [brands, setBrands] = useState<StoredBrandRecord[]>([]);
  const [brand, setBrand] = useState<StoredBrandRecord>(EMPTY_BRAND);
  const [contents, setContents] = useState<PublishedContent[]>([]);
  const [gaps, setGaps] = useState<ContentGap[]>([]);
  const [recommendations, setRecommendations] = useState<MarketingRecommendation[]>([]);
  const [strategies, setStrategies] = useState<ContentStrategy[]>([]);
  const [calendar, setCalendar] = useState<CalendarItem[]>([]);
  const [learningCurve, setLearningCurve] = useState<LearningMetricPoint[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [socialGenerations, setSocialGenerations] = useState<SocialGenerationResult[]>([]);
  const [analyticsReport, setAnalyticsReport] = useState<PerformanceIntelligenceReport | null>(null);
  const [recentRetrievals, setRecentRetrievals] = useState<RecentRetrievalEvent[]>([]);
  const [serverConfig, setServerConfig] = useState<ServerConfigSummary>({
    hindsightBaseUrl: "https://api.hindsight.vectorize.io",
    hasHindsightApiKey: false,
    isVercelRuntime: false,
    llmProvider: "hindsight_reflect",
    llmModel: "hindsight-reflect",
  });

  const [activePage, setActivePage] = useState<NavPage>("overview");
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [chatPrefill, setChatPrefill] = useState("");

  const [hindsightHealth, setHindsightHealth] = useState<HindsightHealthStatus>({
    checking: true,
    connected: false,
    connectionState: "reconnecting",
    baseUrl: "https://api.hindsight.vectorize.io",
    bankId: "marketing-memory-pulseops",
    totalMemories: 0,
    totalDirectives: 0,
  });

  const [liveMemories, setLiveMemories] = useState<HindsightLiveMemoryItem[]>([]);
  const [liveDirectives, setLiveDirectives] = useState<HindsightDirectiveItem[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);
  const [memoriesError, setMemoriesError] = useState<string | null>(null);
  const [lastActionError, setLastActionError] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [strategyLoading, setStrategyLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarPlanSummary, setCalendarPlanSummary] = useState<string | null>(null);
  const [calendarHindsightOffline, setCalendarHindsightOffline] = useState(false);
  const [calendarRetrievedMemories, setCalendarRetrievedMemories] = useState<
    RetrievedHindsightMemory[]
  >([]);
  const [bootstrapping, setBootstrapping] = useState(false);

  const refreshHindsightForBank = useCallback(async (bankId: string) => {
    setHindsightHealth((prev) => ({
      ...prev,
      checking: true,
      connectionState: "reconnecting",
      bankId,
    }));
    setMemoriesLoading(true);
    setMemoriesError(null);
    const headers = { "x-hindsight-bank": bankId };

    try {
      const healthRes = await fetch(
        `/api/hindsight/health?bankId=${encodeURIComponent(bankId)}`,
        { headers }
      );
      const healthJson = (await healthRes.json()) as {
        connected: boolean;
        connectionState?: HindsightConnectionState;
        baseUrl: string;
        bankId: string;
        version?: string;
        bankInitialized?: boolean;
        isVercelRuntime?: boolean;
        totalMemories?: number;
        totalDirectives?: number;
        error?: string;
        serverConfig?: ServerConfigSummary;
      };

      const derivedState: HindsightConnectionState =
        healthJson.connectionState ??
        (healthJson.connected ? "connected" : "disconnected");

      setHindsightHealth({
        checking: false,
        connected: healthJson.connected,
        connectionState: derivedState,
        baseUrl: healthJson.baseUrl,
        bankId: healthJson.bankId,
        version: healthJson.version,
        bankInitialized: healthJson.bankInitialized,
        isVercelRuntime: healthJson.isVercelRuntime,
        totalMemories: healthJson.totalMemories ?? 0,
        totalDirectives: healthJson.totalDirectives ?? 0,
        error: healthJson.error,
      });

      if (healthJson.serverConfig) {
        setServerConfig(healthJson.serverConfig);
      }

      if (healthJson.connected) {
        const memRes = await fetch(
          `/api/hindsight/memories?limit=100&bankId=${encodeURIComponent(bankId)}`,
          { headers }
        );
        const memJson = (await memRes.json()) as {
          ok: boolean;
          items?: HindsightLiveMemoryItem[];
          directives?: HindsightDirectiveItem[];
          error?: string;
        };
        if (memJson.ok) {
          setLiveMemories(memJson.items ?? []);
          setLiveDirectives(memJson.directives ?? []);
        } else {
          setMemoriesError(memJson.error ?? "Failed to fetch memories from Hindsight.");
        }
      } else {
        setLiveMemories([]);
        setLiveDirectives([]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to reach Hindsight API.";
      setHindsightHealth((prev) => ({
        ...prev,
        checking: false,
        connected: false,
        error: msg,
      }));
      setMemoriesError(msg);
    } finally {
      setMemoriesLoading(false);
    }
  }, []);

  const refreshAll = useCallback(
    async (overrideBrandId?: string) => {
      const targetBrandId = overrideBrandId ?? activeBrandId;
      try {
        const url = targetBrandId
          ? `/api/overview?brandId=${encodeURIComponent(targetBrandId)}`
          : "/api/overview";
        const res = await fetch(url);
        const json = (await res.json()) as {
          ok: boolean;
          brands: StoredBrandRecord[];
          brand: StoredBrandRecord;
          contents: PublishedContent[];
          gaps: ContentGap[];
          recommendations: MarketingRecommendation[];
          strategies: ContentStrategy[];
          calendar: CalendarItem[];
          chatMessages: ChatMessage[];
          socialGenerations: SocialGenerationResult[];
          analyticsReport: PerformanceIntelligenceReport | null;
          recentRetrievals: RecentRetrievalEvent[];
          learningCurve: LearningMetricPoint[];
          hindsightHealth?: HindsightHealthStatus;
          serverConfig: ServerConfigSummary;
        };

        if (json.ok) {
          setBrands(json.brands);
          setBrand(json.brand);
          setContents(json.contents);
          setGaps(json.gaps);
          setRecommendations(json.recommendations);
          setStrategies(json.strategies);
          setCalendar(json.calendar);
          setChatMessages(json.chatMessages);
          setSocialGenerations(json.socialGenerations);
          setAnalyticsReport(json.analyticsReport);
          setRecentRetrievals(json.recentRetrievals);
          setLearningCurve(json.learningCurve);
          setServerConfig(json.serverConfig);

          if (json.hindsightHealth) {
            setHindsightHealth(json.hindsightHealth);
            if (json.hindsightHealth.connected) {
              const memRes = await fetch(
                `/api/hindsight/memories?limit=100&bankId=${encodeURIComponent(json.brand.hindsightBankId)}`,
                { headers: { "x-hindsight-bank": json.brand.hindsightBankId } }
              );
              const memJson = (await memRes.json()) as {
                ok: boolean;
                items?: HindsightLiveMemoryItem[];
                directives?: HindsightDirectiveItem[];
              };
              if (memJson.ok) {
                setLiveMemories(memJson.items ?? []);
                setLiveDirectives(memJson.directives ?? []);
              }
            } else {
              setLiveMemories([]);
              setLiveDirectives([]);
            }
          } else {
            await refreshHindsightForBank(json.brand.hindsightBankId);
          }
        }
      } catch (err) {
        setLastActionError(
          err instanceof Error ? err.message : "Failed to load dashboard data from backend."
        );
      } finally {
        setInitialLoading(false);
      }
    },
    [activeBrandId, refreshHindsightForBank]
  );

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", nextTheme);
    }
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("pulseops-theme", nextTheme);
      } catch {
        // ignore storage restrictions
      }
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (typeof window !== "undefined") {
        try {
          const savedTheme = window.localStorage.getItem("pulseops-theme");
          if (savedTheme === "dark" || savedTheme === "light") {
            setThemeState(savedTheme);
            document.documentElement.setAttribute("data-theme", savedTheme);
          } else {
            document.documentElement.setAttribute("data-theme", "light");
          }
        } catch {
          // ignore
        }
        const urlParams = new URLSearchParams(window.location.search);
        const pageParam = urlParams.get("page") as NavPage | null;
        if (
          pageParam &&
          [
            "overview",
            "brand",
            "library",
            "strategy",
            "social",
            "linkedin",
            "calendar",
            "analytics",
            "chat",
            "memory",
          ].includes(pageParam)
        ) {
          setActivePage(pageParam);
        }
      }
      void refreshAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshAll]);

  const refreshHindsight = useCallback(async () => {
    await refreshHindsightForBank(brand.hindsightBankId);
  }, [brand.hindsightBankId, refreshHindsightForBank]);

  const selectBrand = (brandId: string) => {
    setActiveBrandId(brandId);
    void refreshAll(brandId);
  };

  const bootstrapSampleToHindsight = async () => {
    setBootstrapping(true);
    setLastActionError(null);
    try {
      const res = await fetch("/api/hindsight/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: brand.id, bankId: brand.hindsightBankId }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        setLastActionError(json.error ?? "Failed to sync sample memories into Hindsight.");
        return { ok: false, error: json.error };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error while syncing to Hindsight.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    } finally {
      setBootstrapping(false);
    }
  };

  const resetDemoDatabaseAction = async () => {
    setLastActionError(null);
    const res = await fetch("/api/demo/reset", { method: "POST" });
    const json = (await res.json()) as { ok: boolean; brand?: StoredBrandRecord };
    if (json.ok && json.brand) {
      setActiveBrandId(json.brand.id);
      await refreshAll(json.brand.id);
    }
  };

  const openChatWithPrompt = (prompt: string) => {
    setChatPrefill(prompt);
    setActivePage("chat");
  };

  const createBrand: MarketingContextValue["createBrand"] = async (input) => {
    setLastActionError(null);
    try {
      const res = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = (await res.json()) as {
        ok: boolean;
        brand?: StoredBrandRecord;
        hindsightSynced?: boolean;
        hindsightError?: string;
        error?: string;
      };
      if (!json.ok || !json.brand) {
        const msg = json.error ?? "Failed to create brand.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      setActiveBrandId(json.brand.id);
      await refreshAll(json.brand.id);
      return { ok: true, brand: json.brand, hindsightError: json.hindsightError };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error creating brand.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const updateBrand: MarketingContextValue["updateBrand"] = async (next) => {
    setLastActionError(null);
    try {
      const res = await fetch(`/api/brands/${encodeURIComponent(brand.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const json = (await res.json()) as {
        ok: boolean;
        brand?: StoredBrandRecord;
        hindsightError?: string;
        error?: string;
      };
      if (!json.ok || !json.brand) {
        const msg = json.error ?? "Failed to save brand profile.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      setBrand(json.brand);
      await refreshAll(json.brand.id);
      return { ok: true, hindsightError: json.hindsightError };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error updating brand.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const addContent: MarketingContextValue["addContent"] = async (item) => {
    setLastActionError(null);
    try {
      const res = await fetch("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          items: [{ ...item, dataSource: item.dataSource ?? "uploaded" }],
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        hindsightError?: string;
        error?: string;
      };
      if (!json.ok) {
        const msg = json.error ?? "Failed to save content.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      await refreshAll(brand.id);
      return { ok: true, hindsightError: json.hindsightError };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error saving content.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const uploadContentBatch: MarketingContextValue["uploadContentBatch"] = async (items) => {
    setLastActionError(null);
    try {
      const res = await fetch("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          items: items.map((i) => ({ ...i, dataSource: "uploaded" })),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        items?: PublishedContent[];
        hindsightError?: string;
        error?: string;
      };
      if (!json.ok) {
        const msg = json.error ?? "Failed to upload metrics batch.";
        setLastActionError(msg);
        return { ok: false, addedCount: 0, error: msg };
      }
      await refreshAll(brand.id);
      return {
        ok: true,
        addedCount: json.items?.length ?? items.length,
        error: json.hindsightError,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error uploading batch.";
      setLastActionError(msg);
      return { ok: false, addedCount: 0, error: msg };
    }
  };

  const updateContent: MarketingContextValue["updateContent"] = async (id, patch) => {
    setLastActionError(null);
    try {
      const res = await fetch(`/api/content/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        const msg = json.error ?? "Failed to update content item.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error updating content.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const deleteContent: MarketingContextValue["deleteContent"] = async (id) => {
    setLastActionError(null);
    try {
      const res = await fetch(`/api/content/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        const msg = json.error ?? "Failed to delete content item.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error deleting content.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const removeVoiceRule: MarketingContextValue["removeVoiceRule"] = async (ruleId) => {
    setLastActionError(null);
    try {
      const res = await fetch(
        `/api/brands/${encodeURIComponent(brand.id)}/voice-rules/${encodeURIComponent(ruleId)}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        const msg = json.error ?? "Failed to remove voice rule.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error removing rule.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const analyzePerformanceWithHindsight: MarketingContextValue["analyzePerformanceWithHindsight"] =
    async () => {
      setAnalyticsLoading(true);
      setLastActionError(null);
      try {
        const res = await fetch("/api/agent/analytics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            brandId: brand.id,
            bankId: brand.hindsightBankId,
            syncUploadedToHindsight: true,
          }),
        });
        const json = (await res.json()) as {
          ok: boolean;
          report?: PerformanceIntelligenceReport;
          error?: string;
        };
        if (!json.ok || !json.report) {
          const msg = json.error ?? "Failed to run Hindsight performance analysis.";
          setLastActionError(msg);
          return { ok: false, error: msg };
        }
        setAnalyticsReport(json.report);
        await refreshAll(brand.id);
        return { ok: true, report: json.report };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error analyzing performance.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      } finally {
        setAnalyticsLoading(false);
      }
    };

  const logStrategyOutcome: MarketingContextValue["logStrategyOutcome"] = async (
    outcome
  ) => {
    setLastActionError(null);
    try {
      const res = await fetch("/api/hindsight/retain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankId: brand.hindsightBankId,
          kind: "strategy_outcome",
          outcome,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        setLastActionError(json.error ?? "Failed to retain strategy outcome.");
        return { ok: false, error: json.error };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error retaining strategy outcome.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const updateMemoryDocument: MarketingContextValue["updateMemoryDocument"] = async (
    params
  ) => {
    setLastActionError(null);
    try {
      const res = await fetch("/api/hindsight/retain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankId: brand.hindsightBankId,
          kind: "raw",
          raw: {
            documentId: params.documentId,
            content: params.content,
            context: params.context,
            tags: params.tags,
            updateMode: "replace",
          },
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        setLastActionError(json.error ?? "Failed to update memory document in Hindsight.");
        return { ok: false, error: json.error };
      }
      await refreshHindsight();
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error updating memory.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const applyRecommendation = async (recId: string) => {
    const res = await fetch("/api/recommendations/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brandId: brand.id, recId }),
    });
    if (res.ok) {
      await refreshAll(brand.id);
    }
  };

  const generateStrategy = async (
    goal: string,
    timeframeWeeks: number,
    platforms: Platform[]
  ): Promise<ContentStrategy | null> => {
    setStrategyLoading(true);
    setLastActionError(null);
    try {
      const res = await fetch("/api/agent/strategy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          goal,
          timeframeWeeks,
          platforms,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        strategy?: ContentStrategy;
        error?: string;
      };
      if (!json.ok || !json.strategy) {
        setLastActionError(json.error ?? "Failed to generate strategy from Hindsight.");
        return null;
      }
      await refreshAll(brand.id);
      return json.strategy;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error generating strategy.";
      setLastActionError(msg);
      return null;
    } finally {
      setStrategyLoading(false);
    }
  };

  const addPlayToCalendar = async (
    strategyId: string,
    playId: string,
    date?: string
  ) => {
    const res = await fetch("/api/strategies/apply-play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brandId: brand.id, strategyId, playId, date }),
    });
    if (res.ok) {
      await refreshAll(brand.id);
    }
  };

  const addCalendarItem: MarketingContextValue["addCalendarItem"] = async (item) => {
    setLastActionError(null);
    try {
      const res = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: brand.id, item }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        setLastActionError(json.error ?? "Failed to save calendar entry.");
        return { ok: false, error: json.error };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error saving calendar entry.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const updateCalendarItem: MarketingContextValue["updateCalendarItem"] = async (
    id,
    patch
  ) => {
    setLastActionError(null);
    try {
      const res = await fetch(`/api/calendar/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        setLastActionError(json.error ?? "Failed to update calendar entry.");
        return { ok: false, error: json.error };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error updating calendar entry.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const deleteCalendarItem: MarketingContextValue["deleteCalendarItem"] = async (id) => {
    setLastActionError(null);
    try {
      const res = await fetch(`/api/calendar/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) {
        setLastActionError(json.error ?? "Failed to delete calendar entry.");
        return { ok: false, error: json.error };
      }
      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error deleting calendar entry.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const generateAiCalendarPlan: MarketingContextValue["generateAiCalendarPlan"] = async ({
    cadence,
    platforms,
    marketingObjective,
    formats,
    startDate,
    replaceExistingPlanned,
  }) => {
    setCalendarLoading(true);
    setLastActionError(null);
    try {
      const res = await fetch("/api/agent/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          mode: "generate_plan",
          cadence,
          platforms,
          marketingObjective,
          formats,
          startDate,
          replaceExistingPlanned,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        hindsightOffline?: boolean;
        hindsightWarning?: string;
        planSummary?: string;
        items?: CalendarItem[];
        retrievedMemories?: RetrievedHindsightMemory[];
        error?: string;
      };
      if (!json.ok || !json.items) {
        const msg = json.error ?? "Failed to generate AI content calendar.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      setCalendarPlanSummary(json.planSummary ?? null);
      setCalendarHindsightOffline(Boolean(json.hindsightOffline));
      setCalendarRetrievedMemories(json.retrievedMemories ?? []);
      await refreshAll(brand.id);
      return {
        ok: true,
        count: json.items.length,
        hindsightOffline: json.hindsightOffline,
        hindsightWarning: json.hindsightWarning,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error generating calendar.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    } finally {
      setCalendarLoading(false);
    }
  };

  const regenerateCalendarEntry: MarketingContextValue["regenerateCalendarEntry"] = async (
    itemId,
    instruction
  ) => {
    const target = calendar.find((c) => c.id === itemId);
    if (!target) return { ok: false, error: "Calendar entry not found." };

    setLastActionError(null);
    try {
      const res = await fetch("/api/agent/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          mode: "regenerate_item",
          item: target,
          instruction,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        item?: CalendarItem;
        error?: string;
      };
      if (!json.ok || !json.item) {
        const msg = json.error ?? "Failed to regenerate calendar entry.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      await refreshAll(brand.id);
      return { ok: true, item: json.item };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error regenerating entry.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const saveCalendarPreferenceFeedback: MarketingContextValue["saveCalendarPreferenceFeedback"] =
    async (preference) => {
      setLastActionError(null);
      try {
        const res = await fetch("/api/agent/calendar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            brandId: brand.id,
            bankId: brand.hindsightBankId,
            mode: "save_feedback",
            preference,
          }),
        });
        const json = (await res.json()) as {
          ok: boolean;
          directiveCreated?: string;
          hindsightOffline?: boolean;
          hindsightWarning?: string;
          error?: string;
        };
        if (!json.ok) {
          const msg = json.error ?? "Failed to save calendar preference.";
          setLastActionError(msg);
          return { ok: false, error: msg };
        }
        await refreshAll(brand.id);
        return {
          ok: true,
          directiveCreated: json.directiveCreated,
          hindsightOffline: json.hindsightOffline,
          hindsightWarning: json.hindsightWarning,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error saving preference.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
    };

  const sendChatMessage: MarketingContextValue["sendChatMessage"] = async (
    text,
    options
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    setChatLoading(true);
    setLastActionError(null);

    try {
      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          message: trimmed,
          platform: options?.platform,
          format: options?.format,
        }),
      });

      const json = (await res.json()) as {
        ok: boolean;
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
        error?: string;
      };

      if (!json.ok) {
        const errMsg = json.error ?? "Failed to query Hindsight and generate response.";
        setLastActionError(errMsg);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-u`,
            role: "user",
            content: trimmed,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
          {
            id: `msg-${Date.now()}-err`,
            role: "assistant",
            isError: true,
            content: `Hindsight / Generation Error: ${errMsg}`,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        return;
      }

      await refreshAll(brand.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error communicating with agent.";
      setLastActionError(msg);
    } finally {
      setChatLoading(false);
    }
  };

  const submitChatFeedback: MarketingContextValue["submitChatFeedback"] = async (
    messageId,
    action,
    editedContent,
    note
  ) => {
    const target = chatMessages.find((m) => m.id === messageId);
    if (!target || !target.draft) {
      return { ok: false, error: "Draft message not found." };
    }

    const editDistancePct =
      action === "approved"
        ? 0
        : action === "edited" && editedContent
        ? computeEditDistancePct(target.draft.content, editedContent)
        : 65;

    setLastActionError(null);
    try {
      const res = await fetch("/api/agent/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          source: "chat",
          messageId,
          action,
          platform: target.draft.platform,
          pillar: target.draft.pillar,
          topic: target.draft.topic,
          originalDraft: target.draft.content,
          editedDraft: editedContent,
          note,
          editDistancePct,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        hindsightOffline?: boolean;
        hindsightWarning?: string;
        error?: string;
      };
      if (!json.ok) {
        setLastActionError(json.error ?? "Failed to save feedback.");
        return { ok: false, error: json.error };
      }
      if (json.hindsightWarning) {
        setLastActionError(json.hindsightWarning);
      }

      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error submitting feedback.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const generateSocialContent: MarketingContextValue["generateSocialContent"] = async ({
    target,
    topic,
    targetAudience,
    objective,
  }) => {
    setSocialLoading(true);
    setLastActionError(null);
    try {
      const res = await fetch("/api/agent/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          target,
          topic,
          targetAudience,
          objective,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        generation?: SocialGenerationResult;
        error?: string;
      };
      if (!json.ok || !json.generation) {
        const msg = json.error ?? "Failed to generate social content.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      await refreshAll(brand.id);
      return { ok: true, generation: json.generation };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error generating social content.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    } finally {
      setSocialLoading(false);
    }
  };

  const submitSocialFeedback: MarketingContextValue["submitSocialFeedback"] = async ({
    generationId,
    rating,
    note,
  }) => {
    const target = socialGenerations.find((g) => g.id === generationId);
    if (!target) return { ok: false, error: "Generation not found." };

    setLastActionError(null);
    try {
      const res = await fetch("/api/agent/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          source: "social",
          generationId,
          action: rating,
          platform: target.platform,
          pillar: target.target,
          topic: target.topic,
          targetAudience: target.targetAudience,
          originalDraft: target.personalizedContent,
          note,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        hindsightOffline?: boolean;
        hindsightWarning?: string;
        error?: string;
      };
      if (!json.ok) {
        const msg = json.error ?? "Failed to save feedback.";
        setLastActionError(msg);
        return { ok: false, error: msg };
      }
      if (json.hindsightWarning) {
        setLastActionError(json.hindsightWarning);
      }

      await refreshAll(brand.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error storing feedback.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const runRecallSearch: MarketingContextValue["runRecallSearch"] = async (
    query,
    tags
  ) => {
    try {
      const res = await fetch("/api/hindsight/recall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          bankId: brand.hindsightBankId,
          query,
          tags,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        memories?: RetrievedHindsightMemory[];
        error?: string;
      };
      if (!json.ok) {
        return { ok: false, memories: [], error: json.error ?? "Recall failed." };
      }
      await refreshAll(brand.id);
      return { ok: true, memories: json.memories ?? [] };
    } catch (err) {
      return {
        ok: false,
        memories: [],
        error: err instanceof Error ? err.message : "Network error calling recall.",
      };
    }
  };

  const runReflectQuery: MarketingContextValue["runReflectQuery"] = async (query) => {
    try {
      const res = await fetch("/api/hindsight/reflect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankId: brand.hindsightBankId, query }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        text?: string;
        basedOn?: unknown;
        error?: string;
      };
      if (!json.ok) {
        return { ok: false, error: json.error ?? "Reflect failed." };
      }
      return { ok: true, text: json.text, basedOn: json.basedOn };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Network error calling reflect.",
      };
    }
  };

  const runJudgeDemoStep: MarketingContextValue["runJudgeDemoStep"] = async ({
    demoBankId,
    step,
    prompt,
    brandVoiceAndAudience,
    feedback,
  }) => {
    setLastActionError(null);
    try {
      const res = await fetch("/api/hindsight/judge-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          demoBankId,
          step,
          prompt,
          brandVoiceAndAudience,
          feedback,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        output?: string;
        memoriesCountAtStep?: number;
        directivesCountAtStep?: number;
        retrievedMemories?: RetrievedHindsightMemory[];
        activeDirectives?: { id: string; name: string; content: string }[];
        usedProvider?: string;
        error?: string;
      };
      if (!json.ok) {
        const msg = json.error ?? `Judge Demo step ${step} failed.`;
        setLastActionError(msg);
        return { ok: false, error: msg };
      }

      const stepTitles: Record<1 | 2 | 3 | 4, string> = {
        1: "Interaction 1: Cold Start Generic Post",
        2: "Interaction 2: Brand Voice & Audience Retained",
        3: "Interaction 3: User Feedback Retained",
        4: "Interaction 4: Personalized Post (After Memory)",
      };
      const stepInputs: Record<1 | 2 | 3 | 4, string> = {
        1: prompt || "Write a LinkedIn post announcing our AI observability update.",
        2: brandVoiceAndAudience || "Brand Voice & Audience Preferences",
        3: feedback || "User Feedback Critique",
        4: prompt || "Write a new LinkedIn post about reducing multi-agent trace overhead.",
      };

      return {
        ok: true,
        result: {
          step,
          title: stepTitles[step],
          input: stepInputs[step],
          output: json.output ?? "",
          memoriesCountAtStep: json.memoriesCountAtStep ?? 0,
          directivesCountAtStep: json.directivesCountAtStep ?? 0,
          retrievedMemories: json.retrievedMemories,
          activeDirectives: json.activeDirectives,
          usedProvider: json.usedProvider,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error running judge demo.";
      setLastActionError(msg);
      return { ok: false, error: msg };
    }
  };

  const value = useMemo<MarketingContextValue>(
    () => ({
      initialLoading,
      brands,
      brand,
      selectBrand,
      contents,
      gaps,
      recommendations,
      strategies,
      calendar,
      learningCurve,
      chatMessages,
      socialGenerations,
      analyticsReport,
      recentRetrievals,
      serverConfig,
      hindsightHealth,
      liveMemories,
      liveDirectives,
      memoriesLoading,
      memoriesError,
      lastActionError,
      clearLastActionError: () => setLastActionError(null),
      chatLoading,
      strategyLoading,
      socialLoading,
      analyticsLoading,
      calendarLoading,
      calendarPlanSummary,
      calendarHindsightOffline,
      calendarRetrievedMemories,
      bootstrapping,
      refreshAll,
      refreshHindsight,
      bootstrapSampleToHindsight,
      resetDemoDatabaseAction,
      activePage,
      setActivePage,
      theme,
      setTheme,
      toggleTheme,
      chatPrefill,
      setChatPrefill,
      openChatWithPrompt,
      createBrand,
      updateBrand,
      addContent,
      updateContent,
      deleteContent,
      removeVoiceRule,
      uploadContentBatch,
      analyzePerformanceWithHindsight,
      logStrategyOutcome,
      updateMemoryDocument,
      applyRecommendation,
      generateStrategy,
      addPlayToCalendar,
      addCalendarItem,
      updateCalendarItem,
      deleteCalendarItem,
      generateAiCalendarPlan,
      regenerateCalendarEntry,
      saveCalendarPreferenceFeedback,
      sendChatMessage,
      submitChatFeedback,
      generateSocialContent,
      submitSocialFeedback,
      runRecallSearch,
      runReflectQuery,
      runJudgeDemoStep,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      initialLoading,
      brands,
      brand,
      contents,
      gaps,
      recommendations,
      strategies,
      calendar,
      learningCurve,
      chatMessages,
      socialGenerations,
      analyticsReport,
      recentRetrievals,
      serverConfig,
      hindsightHealth,
      liveMemories,
      liveDirectives,
      memoriesLoading,
      memoriesError,
      lastActionError,
      chatLoading,
      strategyLoading,
      socialLoading,
      analyticsLoading,
      calendarLoading,
      calendarPlanSummary,
      calendarHindsightOffline,
      calendarRetrievedMemories,
      bootstrapping,
      activePage,
      theme,
      chatPrefill,
      refreshAll,
      refreshHindsight,
    ]
  );

  return (
    <MarketingMemoryContext.Provider value={value}>
      {children}
    </MarketingMemoryContext.Provider>
  );
}

export function useMarketingMemory() {
  const ctx = useContext(MarketingMemoryContext);
  if (!ctx) {
    throw new Error("useMarketingMemory must be used inside MarketingMemoryProvider");
  }
  return ctx;
}
