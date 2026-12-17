import {
  HindsightClient,
  HindsightError,
  recallResponseToPromptString,
  type RecallResponse,
  type RecallResult,
} from "@vectorize-io/hindsight-client";
import { isValidBankId, sanitizePublicError } from "@/lib/security";
import type { BrandProfile, PublishedContent } from "@/types/marketing";

export interface HindsightConnectionConfig {
  baseUrl: string;
  apiKey?: string;
  bankId: string;
  configError?: string;
  isVercelRuntime: boolean;
}

export const DEFAULT_LOCAL_HINDSIGHT_URL = "http://localhost:8888";
export const DEFAULT_CLOUD_HINDSIGHT_URL = "https://api.hindsight.vectorize.io";
export const DEFAULT_MARKETING_BANK_ID = "marketing-memory-pulseops";

const LOCALHOST_URL_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(\/|$)/i;

export function isVercelRuntimeEnv(): boolean {
  return Boolean(process.env.VERCEL === "1" || process.env.VERCEL_ENV);
}

export function isProductionDeploymentEnv(): boolean {
  return isVercelRuntimeEnv() || process.env.NODE_ENV === "production";
}

export function isLocalhostUrl(url: string): boolean {
  return LOCALHOST_URL_REGEX.test(url.trim());
}

export function normalizeHindsightApiKey(rawKey?: string): string | undefined {
  if (!rawKey) return undefined;
  let cleaned = rawKey.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(/^Bearer\s+/i, "").trim();
  return cleaned || undefined;
}

export function normalizeHindsightBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
}

export function resolveHindsightConfig(
  req?: Request,
  overrideBankId?: string
): HindsightConnectionConfig {
  // Never accept API keys from frontend headers; read secrets strictly from server env
  const headerBank = req?.headers.get("x-hindsight-bank")?.trim();
  const apiKey = normalizeHindsightApiKey(process.env.HINDSIGHT_API_KEY);
  const configuredUrl = process.env.HINDSIGHT_API_URL?.trim();
  const isVercel = isVercelRuntimeEnv();
  const isProd = isProductionDeploymentEnv();

  // Never fall back to localhost in Vercel or production deployments
  const rawBaseUrl = configuredUrl
    ? configuredUrl
    : apiKey || isProd
    ? DEFAULT_CLOUD_HINDSIGHT_URL
    : DEFAULT_LOCAL_HINDSIGHT_URL;
  const baseUrl = normalizeHindsightBaseUrl(rawBaseUrl);

  let configError: string | undefined;
  if (isVercel && isLocalhostUrl(baseUrl)) {
    configError =
      "Invalid HINDSIGHT_API_URL on Vercel (localhost unreachable). Set https://api.hindsight.vectorize.io.";
  }

  const candidateBank =
    overrideBankId?.trim() ||
    headerBank ||
    process.env.HINDSIGHT_DEFAULT_BANK_ID?.trim() ||
    DEFAULT_MARKETING_BANK_ID;

  const bankId = isValidBankId(candidateBank)
    ? candidateBank
    : DEFAULT_MARKETING_BANK_ID;

  return { baseUrl, apiKey, bankId, configError, isVercelRuntime: isVercel };
}

function isTransientHindsightError(err: unknown): boolean {
  if (err instanceof HindsightError) {
    const code = err.statusCode ?? 0;
    if (code === 400 || code === 401 || code === 403 || code === 404) return false;
    return code >= 500 || code === 429;
  }
  return true;
}

export async function withTimeoutAndRetry<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options?: { timeoutMs?: number; maxRetries?: number }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 8000;
  const maxRetries = options?.maxRetries ?? 2;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Hindsight request timed out")), timeoutMs);
    try {
      const result = await Promise.race([
        operation(controller.signal),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener(
            "abort",
            () => reject(new Error(`Hindsight request timed out after ${timeoutMs}ms`)),
            { once: true }
          );
        }),
      ]);
      clearTimeout(timer);
      return result;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt >= maxRetries || !isTransientHindsightError(err)) {
        throw err;
      }
      const backoffMs = 250 * Math.pow(3, attempt);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastErr;
}

export function isAuthErrorStatus(statusCode?: number): boolean {
  return statusCode === 401 || statusCode === 403;
}

export class HindsightDegradedAuthError extends Error {
  statusCode: number;
  version: string;
  constructor(message: string, statusCode: number, version: string) {
    super(message);
    this.name = "HindsightDegradedAuthError";
    this.statusCode = statusCode;
    this.version = version;
  }
}

/**
 * Verifies live Hindsight server connectivity and API authentication,
 * and ensures the target memory bank exists when authenticated.
 */
export async function verifyHindsightBankConnection(
  client: HindsightClient,
  bankId: string,
  options?: { autoCreateBank?: boolean; brandName?: string; configError?: string }
): Promise<{
  version: string;
  bankInitialized: boolean;
  totalMemories: number;
  totalDirectives: number;
}> {
  if (options?.configError) {
    throw new Error(options.configError);
  }

  const versionRes = await withTimeoutAndRetry(
    (signal) => client.getVersion({ signal }),
    { timeoutMs: 7000, maxRetries: 1 }
  );
  let totalMemories = 0;
  let totalDirectives = 0;
  let bankInitialized = false;

  try {
    const memList = await withTimeoutAndRetry(
      (signal) => client.listMemories(bankId, { limit: 1, signal }),
      { timeoutMs: 7000, maxRetries: 1 }
    );
    totalMemories = memList.total ?? 0;
    bankInitialized = true;
  } catch (err) {
    if (err instanceof HindsightError && isAuthErrorStatus(err.statusCode)) {
      console.error(
        `[Hindsight] Auth failed (${err.statusCode}) verifying bank "${bankId}": ${sanitizePublicError(err.message)}`
      );
      throw new HindsightDegradedAuthError(
        "Hindsight auth required — running in SQLite fallback mode.",
        err.statusCode ?? 401,
        versionRes.api_version
      );
    }
    if (options?.autoCreateBank) {
      await withTimeoutAndRetry(
        () => ensureMarketingBank(client, bankId, options.brandName),
        { timeoutMs: 7000, maxRetries: 1 }
      );
      const memList = await withTimeoutAndRetry(
        (signal) => client.listMemories(bankId, { limit: 1, signal }),
        { timeoutMs: 7000, maxRetries: 1 }
      );
      totalMemories = memList.total ?? 0;
      bankInitialized = true;
    }
  }

  if (bankInitialized && options?.autoCreateBank) {
    try {
      await withTimeoutAndRetry(
        (signal) => client.getBankConfig(bankId, { signal }),
        { timeoutMs: 7000, maxRetries: 1 }
      );
    } catch (err) {
      if (err instanceof HindsightError && err.statusCode === 404) {
        await withTimeoutAndRetry(
          () => ensureMarketingBank(client, bankId, options.brandName),
          { timeoutMs: 7000, maxRetries: 1 }
        );
      } else if (err instanceof HindsightError && isAuthErrorStatus(err.statusCode)) {
        console.error(
          `[Hindsight] Bank config auth failed (${err.statusCode}) for "${bankId}": ${sanitizePublicError(err.message)}`
        );
        throw new HindsightDegradedAuthError(
          "Hindsight auth required — running in SQLite fallback mode.",
          err.statusCode ?? 401,
          versionRes.api_version
        );
      }
    }
  }

  try {
    const directives = await withTimeoutAndRetry(
      (signal) => client.listDirectives(bankId, { limit: 50, signal }),
      { timeoutMs: 7000, maxRetries: 1 }
    );
    totalDirectives = directives.items?.length ?? 0;
  } catch (err) {
    if (err instanceof HindsightError && isAuthErrorStatus(err.statusCode)) {
      console.error(
        `[Hindsight] Directive auth failed (${err.statusCode}) for "${bankId}": ${sanitizePublicError(err.message)}`
      );
      throw new HindsightDegradedAuthError(
        "Hindsight auth required — running in SQLite fallback mode.",
        err.statusCode ?? 401,
        versionRes.api_version
      );
    }
    totalDirectives = 0;
  }

  return {
    version: versionRes.api_version,
    bankInitialized,
    totalMemories,
    totalDirectives,
  };
}

export function createHindsightClient(config: HindsightConnectionConfig): HindsightClient {
  return new HindsightClient({
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    userAgent: "marketing-memory-ai/1.0.0",
    maxAttempts: 2,
  });
}

export function formatHindsightError(err: unknown): {
  message: string;
  statusCode: number;
  details?: unknown;
} {
  if (err instanceof HindsightError) {
    return {
      message: sanitizePublicError(err.message, "Hindsight API request failed"),
      statusCode: err.statusCode ?? 502,
    };
  }
  if (err instanceof Error) {
    const causeMsg =
      err.cause instanceof Error ? ` (${sanitizePublicError(err.cause.message)})` : "";
    return {
      message: `${sanitizePublicError(err.message)}${causeMsg}`,
      statusCode: 503,
    };
  }
  return {
    message: "Unknown Hindsight API error",
    statusCode: 500,
  };
}

/**
 * Ensures the Hindsight Memory Bank exists and is configured to extract
 * all 10 marketing intelligence dimensions.
 */
export async function ensureMarketingBank(
  client: HindsightClient,
  bankId: string,
  brandName = "Marketing Memory AI"
) {
  const bank = await client.createBank(bankId, {
    name: `${brandName} Marketing Brain`,
    retainMission:
      "Extract and structure facts about: (1) company brand identity, (2) brand voice and tone rules, (3) target audience personas and pain points, (4) previously published content, (5) content topics and keywords, (6) content performance metrics (impressions, engagement rate, clicks), (7) user feedback and edits on generated content, (8) marketing strategies that worked, (9) marketing strategies that did not work, and (10) explicit user preferences.",
    reflectMission:
      "Act as an expert B2B marketing strategist and brand voice steward. Ground every recommendation, content strategy, and social draft in recalled performance metrics, audience preferences, past feedback critiques, and proven vs. failed strategies.",
    observationsMission:
      "Synthesize durable patterns across published content metrics, user critiques, brand voice constraints, and strategy outcomes so recommendations measurably improve over time.",
    enableObservations: true,
    enableTextSearch: true,
    enableTemporalRetrieval: true,
    enableGraphRetrieval: true,
    enableReranking: true,
  });

  try {
    await client.updateBankConfig(bankId, {
      enableAutoConsolidation: true,
    });
  } catch {
    // Bank config API may be disabled on some Hindsight deployments
  }

  return bank;
}

export async function retainBrandProfileToHindsight(
  client: HindsightClient,
  bankId: string,
  brand: BrandProfile
) {
  const audienceSummary = brand.audienceSegments
    .map(
      (s) =>
        `- ${s.name} (${s.role}): Pain points: ${s.painPoints.join("; ")}. Preferred formats: ${s.preferredFormats.join(", ")}.`
    )
    .join("\n");

  const identityDoc = [
    `Company Brand Identity: ${brand.name} — "${brand.tagline}" (${brand.industry}, ${brand.website}).`,
    `Mission: ${brand.mission}`,
    `Content Pillars & Core Topics: ${brand.contentPillars.join(", ")}.`,
    `Target Audience Segments:\n${audienceSummary}`,
  ].join("\n\n");

  const voiceDoc = [
    `Brand Voice & Tone Calibration for ${brand.name}:`,
    `- Technical vs Accessible: ${brand.tone.technicalVsAccessible}/100`,
    `- Bold vs Measured: ${brand.tone.boldVsMeasured}/100`,
    `- Data-Driven vs Narrative: ${brand.tone.storyVsData}/100`,
    `- Concise vs Detailed: ${brand.tone.conciseVsDetailed}/100`,
    `Preferred Domain Keywords & Terms: ${brand.preferredTerms.join(", ")}.`,
    `Banned Words / Anti-patterns (User Preference): ${brand.bannedWords.join(", ")}.`,
    brand.learnedVoiceRules.length > 0
      ? `Active Voice Rules:\n${brand.learnedVoiceRules.map((r) => `- ${r.rule} (Source: ${r.source})`).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const retainRes = await client.retainBatch(bankId, [
    {
      content: identityDoc,
      document_id: "brand_identity_profile",
      update_mode: "replace",
      context: "Company brand identity, target audience, and content pillars",
      tags: ["brand_identity", "target_audience", "topics_keywords"],
      metadata: {
        brand_name: brand.name,
        industry: brand.industry,
        category: "brand_identity",
      },
      timestamp: new Date().toISOString(),
    },
    {
      content: voiceDoc,
      document_id: "brand_voice_and_preferences",
      update_mode: "replace",
      context: "Brand voice, tone sliders, preferred keywords, banned words, and user preferences",
      tags: ["brand_voice", "user_preferences", "topics_keywords"],
      metadata: {
        brand_name: brand.name,
        category: "brand_voice",
      },
      timestamp: new Date().toISOString(),
    },
  ]);

  // Also sync hard banned-word and voice directives
  try {
    const existingDirectives = await client.listDirectives(bankId, { limit: 50 });
    const existingNames = new Set(existingDirectives.items.map((d) => d.name));
    if (brand.bannedWords.length > 0 && !existingNames.has("Brand Banned Vocabulary")) {
      await client.createDirective(
        bankId,
        "Brand Banned Vocabulary",
        `Never use these banned words, hype phrases, or emojis in generated copy: ${brand.bannedWords.join(", ")}.`,
        { priority: 100, isActive: true, tags: ["brand_voice", "user_preferences"] }
      );
    }
    for (const rule of brand.learnedVoiceRules) {
      const directiveName = `Voice Rule ${rule.id}`;
      if (!existingNames.has(directiveName)) {
        await client.createDirective(bankId, directiveName, rule.rule, {
          priority: 80,
          isActive: true,
          tags: ["brand_voice", "user_feedback"],
        });
      }
    }
  } catch {
    // Directives are optional enhancement; retainBatch already succeeded
  }

  return retainRes;
}

export async function retainPublishedContentToHindsight(
  client: HindsightClient,
  bankId: string,
  post: PublishedContent
) {
  const outcomeTag =
    post.performanceTier === "High"
      ? "strategy_worked"
      : post.performanceTier === "Low"
      ? "strategy_did_not_work"
      : "strategy_neutral";

  const contentText = [
    `Published ${post.platform} ${post.format} (${post.publishedAt}): "${post.title}"`,
    `Content Pillar / Topic: ${post.pillar}`,
    `Post Copy: ${post.body}`,
    `Performance Metrics: ${post.impressions} impressions, ${post.likes} likes, ${post.comments} comments, ${post.shares} shares, ${post.clicks} clicks, ${post.engagementRate}% engagement rate (${post.performanceTier} ROI tier).`,
    `Outcome Lesson (${post.performanceTier === "Low" ? "Strategy that did not work" : "Performance takeaway"}): ${post.keyTakeaway}`,
  ].join("\n");

  return client.retain(bankId, contentText, {
    documentId: `published_content_${post.id}`,
    updateMode: "replace",
    timestamp: post.publishedAt,
    context: `Published ${post.platform} ${post.format} performance record`,
    tags: [
      "published_content",
      "topics_keywords",
      "performance_metrics",
      outcomeTag,
      post.platform.toLowerCase(),
      post.pillar.toLowerCase().replace(/\s+/g, "_"),
    ],
    metadata: {
      content_id: post.id,
      platform: post.platform,
      format: post.format,
      pillar: post.pillar,
      engagement_rate: String(post.engagementRate),
      impressions: String(post.impressions),
      performance_tier: post.performanceTier,
    },
  });
}

export interface RetrievedMemorySummary {
  id: string;
  text: string;
  type: string;
  context?: string | null;
  tags?: string[] | null;
  documentId?: string | null;
  occurredAt?: string | null;
  score?: number | null;
}

export async function recallRelevantMarketingContext(
  client: HindsightClient,
  bankId: string,
  query: string,
  options?: { tags?: string[]; maxTokens?: number }
): Promise<{
  raw: RecallResponse;
  promptString: string;
  memories: RetrievedMemorySummary[];
}> {
  const raw = await client.recall(bankId, query, {
    budget: "mid",
    maxTokens: options?.maxTokens ?? 2400,
    includeEntities: true,
    tags: options?.tags,
    tagsMatch: "any",
  });

  const promptString = recallResponseToPromptString(raw);
  const memories: RetrievedMemorySummary[] = (raw.results ?? []).map(
    (r: RecallResult) => ({
      id: r.id,
      text: r.text,
      type: r.type ?? "experience",
      context: r.context,
      tags: r.tags,
      documentId: r.document_id,
      occurredAt: r.occurred_start ?? r.mentioned_at ?? null,
      score:
        (r.scores as Record<string, number | undefined> | null | undefined)
          ?.final ??
        (r.scores as Record<string, number | undefined> | null | undefined)
          ?.reranker ??
        null,
    })
  );

  return { raw, promptString, memories };
}

export interface SafeRecallResult {
  hindsightOffline: boolean;
  warning: string | null;
  promptString: string;
  memories: RetrievedMemorySummary[];
  activeDirectives: { id: string; name: string; content: string }[];
  reflectText: string | null;
}

/**
 * Safely ensures the target Hindsight bank exists, recalls relevant context
 * across one or more queries, loads active directives, and optionally runs Reflect.
 * Never throws on Hindsight connection/auth errors so callers can degrade gracefully
 * to SQLite brand context while warning honestly that 0 Hindsight memories were used.
 */
export async function safeRecallWorkflowContext(params: {
  client: HindsightClient;
  baseUrl: string;
  bankId: string;
  brandName: string;
  queries: { query: string; maxTokens?: number; tags?: string[] }[];
  ensureBank?: boolean;
  reflectQuery?: string;
}): Promise<SafeRecallResult> {
  const {
    client,
    baseUrl,
    bankId,
    brandName,
    queries,
    ensureBank = true,
    reflectQuery,
  } = params;

  try {
    const workflowRes = await withTimeoutAndRetry(
      async () => {
        if (ensureBank) {
          await ensureMarketingBank(client, bankId, brandName);
        }

        const [recallResults, directivesRes, reflectRes] = await Promise.all([
          Promise.all(
            queries.map((q) =>
              recallRelevantMarketingContext(client, bankId, q.query, {
                maxTokens: q.maxTokens,
                tags: q.tags,
              })
            )
          ),
          client.listDirectives(bankId, { limit: 50 }).catch(() => ({ items: [] })),
          reflectQuery
            ? client
                .reflect(bankId, reflectQuery, { budget: "mid", includeFacts: false })
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        return { recallResults, directivesRes, reflectRes };
      },
      { timeoutMs: 9000, maxRetries: 1 }
    );

    const { recallResults, directivesRes, reflectRes } = workflowRes;

    const seenIds = new Set<string>();
    const memories: RetrievedMemorySummary[] = [];
    for (const r of recallResults) {
      for (const m of r.memories) {
        if (!seenIds.has(m.id)) {
          seenIds.add(m.id);
          memories.push(m);
        }
      }
    }

    const promptParts = recallResults.map((r) => r.promptString).filter(Boolean);
    if (reflectRes?.text) {
      promptParts.push(`\nHINDSIGHT REFLECT SYNTHESIS:\n${reflectRes.text}`);
    }

    const activeDirectives = (directivesRes.items ?? [])
      .filter((d) => d.is_active !== false)
      .map((d) => ({ id: d.id, name: d.name, content: d.content }));

    return {
      hindsightOffline: false,
      warning: null,
      promptString: promptParts.join("\n"),
      memories,
      activeDirectives,
      reflectText: reflectRes?.text ?? null,
    };
  } catch (err) {
    const formatted = formatHindsightError(err);
    console.warn(`[Hindsight] Safe recall degraded (${baseUrl}) for "${bankId}": ${formatted.message}`);
    return {
      hindsightOffline: true,
      warning: `Hindsight unavailable (${formatted.statusCode === 401 || formatted.statusCode === 403 ? "auth required" : "offline"}). Using SQLite fallback — 0 Hindsight memories used.`,
      promptString: "",
      memories: [],
      activeDirectives: [],
      reflectText: null,
    };
  }
}

export async function safeRetainOperation<T>(
  operation: () => Promise<T>,
  baseUrl: string
): Promise<{ ok: boolean; data?: T; warning?: string }> {
  try {
    const data = await withTimeoutAndRetry(() => operation(), {
      timeoutMs: 9000,
      maxRetries: 1,
    });
    return { ok: true, data };
  } catch (err) {
    const formatted = formatHindsightError(err);
    console.warn(`[Hindsight] Safe retain fallback (${baseUrl}): ${formatted.message}`);
    return {
      ok: false,
      warning: `Hindsight unavailable (${formatted.statusCode === 401 || formatted.statusCode === 403 ? "auth required" : "offline"}). Saved in SQLite fallback only.`,
    };
  }
}
