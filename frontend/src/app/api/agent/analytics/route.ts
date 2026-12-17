import { NextResponse } from "next/server";
import {
  getBrandById,
  insertRetrievalLogInDb,
  listContentsInDb,
  markContentIngestedInDb,
  saveAnalyticsReportInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
  retainPublishedContentToHindsight,
  safeRecallWorkflowContext,
  safeRetainOperation,
} from "@/lib/hindsightServer";
import { generateWithLlmOrHindsight, resolveLlmConfig } from "@/lib/llmProvider";
import { buildOfflineAnalyticsFallback } from "@/lib/offlineFallback";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";
import type {
  AnalyticsRecommendationItem,
  ContentFormat,
  Platform,
} from "@/types/marketing";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "agent_analytics", 25, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      brandId?: string;
      bankId?: string;
      syncUploadedToHindsight?: boolean;
    };

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    const hindsight = createHindsightClient(config);
    const llmConfig = resolveLlmConfig();

    // Aggregate metrics across Views, Likes, Comments, Shares, Clicks, Engagement Rate, Format, Topic, Date
    const sorted = [...contents].sort((a, b) => b.engagementRate - a.engagementRate);
    const topPerformers = sorted.slice(0, 3);
    const lowPerformers = sorted.filter((c) => c.performanceTier === "Low" || c.engagementRate < 2.5).slice(0, 3);

    const formatStats = new Map<string, { engSum: number; views: number; clicks: number; count: number }>();
    const topicStats = new Map<string, { engSum: number; views: number; clicks: number; count: number; latestDate: string }>();

    for (const item of contents) {
      const f = formatStats.get(item.format) ?? { engSum: 0, views: 0, clicks: 0, count: 0 };
      formatStats.set(item.format, {
        engSum: f.engSum + item.engagementRate,
        views: f.views + item.impressions,
        clicks: f.clicks + item.clicks,
        count: f.count + 1,
      });

      const t = topicStats.get(item.pillar) ?? {
        engSum: 0,
        views: 0,
        clicks: 0,
        count: 0,
        latestDate: item.publishedAt,
      };
      topicStats.set(item.pillar, {
        engSum: t.engSum + item.engagementRate,
        views: t.views + item.impressions,
        clicks: t.clicks + item.clicks,
        count: t.count + 1,
        latestDate: item.publishedAt > t.latestDate ? item.publishedAt : t.latestDate,
      });
    }

    const formatSummary = Array.from(formatStats.entries())
      .map(([fmt, st]) => ({
        format: fmt,
        avgEng: Number((st.engSum / st.count).toFixed(2)),
        count: st.count,
        clicks: st.clicks,
      }))
      .sort((a, b) => b.avgEng - a.avgEng);

    const topicSummary = Array.from(topicStats.entries())
      .map(([topic, st]) => ({
        topic,
        avgEng: Number((st.engSum / st.count).toFixed(2)),
        count: st.count,
        latestDate: st.latestDate,
      }))
      .sort((a, b) => b.avgEng - a.avgEng);

    const demoCount = contents.filter((c) => c.dataSource !== "uploaded").length;
    const uploadedCount = contents.filter((c) => c.dataSource === "uploaded").length;

    // 1. Safely retain extracted performance patterns & recall historical context (graceful if offline)
    const patternDoc = [
      `Content Performance Analytics Pattern Snapshot (${new Date().toISOString().slice(0, 10)}) for ${brand.name}:`,
      `Dataset Scope: ${contents.length} total posts (${uploadedCount} uploaded, ${demoCount} demo).`,
      `Top-Performing Content: ${topPerformers.map((p) => `"${p.title}" (${p.platform} ${p.format}, ${p.engagementRate}% eng, ${p.impressions} views, ${p.clicks} clicks)`).join(" | ")}`,
      `Low-Performing Content: ${lowPerformers.length > 0 ? lowPerformers.map((p) => `"${p.title}" (${p.platform} ${p.format}, ${p.engagementRate}% eng): ${p.keyTakeaway}`).join(" | ") : "None below 2.5% threshold."}`,
      `Audience Format Preferences: ${formatSummary.map((f) => `${f.format} (${f.avgEng}% avg eng across ${f.count} posts)`).join(", ")}`,
      `Topic Performance Ranking: ${topicSummary.map((t) => `${t.topic} (${t.avgEng}% avg eng, ${t.count} posts, latest ${t.latestDate})`).join("; ")}`,
    ].join("\n");

    const recallState = await safeRecallWorkflowContext({
      client: hindsight,
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      brandName: brand.name,
      ensureBank: true,
      queries: [
        {
          query: `performance patterns audience preferences successful topics weak strategies content gaps user feedback ${brand.name}`,
          maxTokens: 2400,
        },
      ],
    });

    let patternsRetainedCount = 0;
    if (!recallState.hindsightOffline) {
      if (body.syncUploadedToHindsight) {
        const uningested = contents.filter((c) => !c.ingestedToMemory);
        for (const item of uningested) {
          const synced = await safeRetainOperation(
            () => retainPublishedContentToHindsight(hindsight, config.bankId, item),
            config.baseUrl
          );
          if (synced.ok) markContentIngestedInDb(item.id);
        }
      }

      const retainAttempt = await safeRetainOperation(
        () =>
          hindsight.retainBatch(config.bankId, [
            {
              content: patternDoc,
              document_id: "analytics_performance_patterns",
              update_mode: "replace",
              context:
                "Aggregated content performance patterns across views, engagement, formats, and topics",
              tags: [
                "performance_metrics",
                "performance_pattern",
                "audience_preferences",
                "successful_topics",
                "weak_strategies",
              ],
              metadata: {
                total_posts: String(contents.length),
                uploaded_count: String(uploadedCount),
                demo_count: String(demoCount),
              },
              timestamp: new Date().toISOString(),
            },
          ]),
        config.baseUrl
      );
      if (retainAttempt.ok) {
        patternsRetainedCount = retainAttempt.data?.items_count ?? 1;
      }
    }

    const activeDirectives = recallState.activeDirectives
      .map((d) => `- ${d.name}: ${d.content}`)
      .join("\n");

    const systemPrompt = `You are a Content Performance Analytics Strategist for ${brand.name}.
Analyze the performance pattern snapshot and historical Hindsight memories below.
Clearly distinguish between uploaded real metrics vs. demo sample metrics if mentioned.

ACTIVE HINDSIGHT DIRECTIVES:
${activeDirectives || "(None)"}

CURRENT PERFORMANCE SUMMARY:
${patternDoc}

Return ONLY valid JSON:
{
  "audiencePreferences": ["2-3 concise insights on which formats, platforms, and interaction types the audience prefers"],
  "successfulTopics": ["2-3 topics/pillars with highest engagement and clicks"],
  "weakStrategies": ["2-3 low-performing patterns, formats, or framings to retire or rework"],
  "potentialGaps": ["2-3 under-covered or un-repurposed topic gaps"],
  "futureRecommendations": [
    {
      "title": "Recommended next content piece",
      "platform": "LinkedIn | Instagram | X | Facebook | Blog | Newsletter",
      "format": "Carousel | Thread | Deep Dive | Case Study | Short Post | Product Update",
      "topic": "Content pillar/topic",
      "rationale": "Why this is recommended based on Hindsight historical memory & metrics",
      "expectedImpact": "Expected lift or business value"
    }
  ]
}`;

    const generated = await generateWithLlmOrHindsight({
      llmConfig,
      hindsightClient: hindsight,
      bankId: config.bankId,
      systemPrompt,
      userPrompt:
        "Identify audience preferences, successful topics, weak strategies, potential content gaps, and generate 3 recommendations for future content.",
      retrievedPromptContext: recallState.promptString,
      retrievedMemories: recallState.memories,
      hindsightOffline: recallState.hindsightOffline,
      offlineFallback: () => {
        const fb = buildOfflineAnalyticsFallback({
          brand,
          topPerformers,
          lowPerformers,
          formatSummary,
          topicSummary,
        });
        return {
          text: `Offline SQLite analytics computed across ${contents.length} local posts.`,
          structured: fb as unknown as Record<string, unknown>,
        };
      },
      responseSchema: {
        type: "object",
        properties: {
          audiencePreferences: { type: "array", items: { type: "string" } },
          successfulTopics: { type: "array", items: { type: "string" } },
          weakStrategies: { type: "array", items: { type: "string" } },
          potentialGaps: { type: "array", items: { type: "string" } },
          futureRecommendations: { type: "array" },
        },
        required: [
          "audiencePreferences",
          "successfulTopics",
          "weakStrategies",
          "potentialGaps",
          "futureRecommendations",
        ],
      },
    });

    const isOffline = Boolean(recallState.hindsightOffline || generated.hindsightOffline);
    const hindsightWarning = isOffline
      ? recallState.warning ??
        `Hindsight offline at ${config.baseUrl}. Report computed strictly from SQLite content metrics — zero Hindsight patterns were retained or recalled.`
      : undefined;

    const parsed = generated.structured as {
      audiencePreferences?: string[];
      successfulTopics?: string[];
      weakStrategies?: string[];
      potentialGaps?: string[];
      futureRecommendations?: Array<Partial<AnalyticsRecommendationItem>>;
    } | null;

    const fallbackRecs: AnalyticsRecommendationItem[] = [
      {
        title: `Scale ${formatSummary[0]?.format ?? "Carousel"}s on ${topicSummary[0]?.topic ?? brand.contentPillars[0]}`,
        platform: topPerformers[0]?.platform ?? "LinkedIn",
        format: (formatSummary[0]?.format as ContentFormat) ?? "Carousel",
        topic: topicSummary[0]?.topic ?? brand.contentPillars[0],
        rationale: isOffline
          ? `Highest historical engagement (${formatSummary[0]?.avgEng ?? 5.5}% avg) from SQLite metrics (Hindsight offline).`
          : `Highest historical engagement (${formatSummary[0]?.avgEng ?? 5.5}% avg) recalled from Hindsight performance patterns.`,
        expectedImpact: "Sustained high share & click-through rate",
      },
    ];

    const report = {
      generatedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      usedProvider: generated.usedProvider,
      hindsightOffline: isOffline,
      hindsightWarning,
      patternsRetainedCount: isOffline ? 0 : patternsRetainedCount,
      audiencePreferences:
        parsed?.audiencePreferences ??
        formatSummary.slice(0, 2).map((f) => `${f.format} averages ${f.avgEng}% engagement (${f.clicks} clicks).`),
      successfulTopics:
        parsed?.successfulTopics ??
        topicSummary.slice(0, 2).map((t) => `${t.topic}: ${t.avgEng}% avg engagement across ${t.count} posts.`),
      weakStrategies:
        parsed?.weakStrategies ??
        (lowPerformers.length > 0
          ? lowPerformers.map((p) => `${p.format} "${p.title}" (${p.engagementRate}% eng): ${p.keyTakeaway}`)
          : ["Generic announcement posts without concrete metrics underperform."]),
      potentialGaps:
        parsed?.potentialGaps ??
        topicSummary
          .filter((t) => t.count <= 1)
          .map((t) => `${t.topic} only has ${t.count} post (latest ${t.latestDate}).`),
      futureRecommendations:
        parsed?.futureRecommendations && parsed.futureRecommendations.length > 0
          ? parsed.futureRecommendations.map((r) => ({
              title: r.title ?? "Data-backed follow-up post",
              platform: (r.platform as Platform) ?? "LinkedIn",
              format: (r.format as ContentFormat) ?? "Carousel",
              topic: r.topic ?? brand.contentPillars[0],
              rationale:
                r.rationale ??
                (isOffline
                  ? "Grounded in local SQLite performance metrics."
                  : "Grounded in Hindsight performance memory."),
              expectedImpact: r.expectedImpact ?? "Higher ICP engagement",
            }))
          : fallbackRecs,
      retrievedMemories: isOffline ? [] : recallState.memories,
    };

    saveAnalyticsReportInDb(brand.id, report);
    if (!isOffline) {
      insertRetrievalLogInDb(brand.id, {
        id: `ret-${Date.now()}`,
        timestamp: report.generatedAt,
        sourceModule: "Performance Analytics",
        query: "Performance patterns & future recommendations",
        recalledCount: recallState.memories.length,
        memories: recallState.memories,
      });
    }

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      report,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
