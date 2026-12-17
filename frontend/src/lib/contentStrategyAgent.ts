import type { HindsightClient } from "@vectorize-io/hindsight-client";
import {
  DEFAULT_CLOUD_HINDSIGHT_URL,
  safeRecallWorkflowContext,
  safeRetainOperation,
  type RetrievedMemorySummary,
} from "./hindsightServer";
import { generateWithLlmOrHindsight, type LlmConfig } from "./llmProvider";
import { buildOfflineStrategyFallback } from "./offlineFallback";
import type {
  AgentWorkflowStep,
  BrandProfile,
  ContentFormat,
  ContentStrategy,
  Platform,
  PublishedContent,
  StrategyPlay,
} from "@/types/marketing";

export interface StrategyAgentInput {
  hindsight: HindsightClient;
  baseUrl?: string;
  bankId: string;
  llmConfig: LlmConfig;
  brand: BrandProfile;
  publishedContents: PublishedContent[];
  goal: string;
  timeframeWeeks: number;
  platforms: Platform[];
}

export interface StrategyAgentResult {
  strategy: ContentStrategy;
  retrievedMemories: RetrievedMemorySummary[];
  usedProvider: string;
}

function analyzePublishedHistory(
  brand: BrandProfile,
  posts: PublishedContent[]
) {
  const nowMs = Date.now();
  const topicsCovered = posts.map(
    (p) => `${p.title} [${p.platform} ${p.format} | ${p.pillar} | ${p.engagementRate}% eng | ${p.publishedAt}]`
  );

  const pillarStats = brand.contentPillars.map((pillar) => {
    const matching = posts.filter((p) => p.pillar === pillar);
    const avgEng =
      matching.length > 0
        ? Number(
            (matching.reduce((s, m) => s + m.engagementRate, 0) / matching.length).toFixed(2)
          )
        : 0;
    const latestDate = matching
      .map((m) => Date.parse(m.publishedAt))
      .filter((t) => !Number.isNaN(t))
      .sort((a, b) => b - a)[0];
    const daysSince = latestDate
      ? Math.max(0, Math.round((nowMs - latestDate) / 86400000))
      : 90;
    return { pillar, count: matching.length, avgEng, daysSince };
  });

  const sortedByEng = [...posts].sort((a, b) => b.engagementRate - a.engagementRate);
  const topWinners = sortedByEng.slice(0, 3);
  const lowPerformers = sortedByEng.filter((p) => p.performanceTier === "Low").slice(0, 3);

  const inferredGaps = pillarStats
    .filter((s) => s.count === 0 || s.daysSince >= 14)
    .sort((a, b) => b.daysSince - a.daysSince)
    .map(
      (s) =>
        `${s.pillar}: ${s.count} historical posts, ${s.daysSince} days since last post (${s.avgEng}% avg eng)`
    );

  return {
    topicsCovered,
    pillarStats,
    topWinners,
    lowPerformers,
    inferredGaps,
  };
}

export async function runContentStrategyAgent(
  input: StrategyAgentInput
): Promise<StrategyAgentResult> {
  const {
    hindsight,
    baseUrl = DEFAULT_CLOUD_HINDSIGHT_URL,
    bankId,
    llmConfig,
    brand,
    publishedContents,
    goal,
    timeframeWeeks,
    platforms,
  } = input;
  const steps: AgentWorkflowStep[] = [];

  // Step 1: Receive company profile
  steps.push({
    step: 1,
    name: "Receive Company Profile",
    status: "completed",
    summary: `Loaded ${brand.name} (${brand.industry}), ${brand.contentPillars.length} pillars, and ${brand.audienceSegments.length} ICP segments from SQLite.`,
  });

  // Step 2: Safely retrieve relevant memories from Hindsight (graceful if offline)
  const recallState = await safeRecallWorkflowContext({
    client: hindsight,
    baseUrl,
    bankId,
    brandName: brand.name,
    ensureBank: true,
    queries: [
      {
        query: `${brand.name} brand identity voice tone target audience user preferences ${goal}`,
        maxTokens: 1800,
      },
      {
        query: `published content topics performance metrics strategies that worked strategies that did not work user feedback ${platforms.join(" ")}`,
        maxTokens: 2200,
      },
    ],
    reflectQuery: `Based on all historical memories, feedback, and performance metrics for ${brand.name}, what content strategies worked best, what failed, and what tone/preferences must guide the next ${timeframeWeeks}-week plan for "${goal}"?`,
  });

  const retrievedMemories = recallState.memories;
  const activeDirectives = recallState.activeDirectives;

  const memoryLevel: "Cold Start" | "Developing" | "Mature" =
    retrievedMemories.length >= 12 || activeDirectives.length >= 3
      ? "Mature"
      : retrievedMemories.length >= 4
      ? "Developing"
      : "Cold Start";

  steps.push({
    step: 2,
    name: "Retrieve Relevant Hindsight Memories",
    status: recallState.hindsightOffline ? "skipped" : "completed",
    summary: recallState.hindsightOffline
      ? `Hindsight offline (${baseUrl}) — skipped recall; 0 Hindsight memories retrieved.`
      : `Recalled ${retrievedMemories.length} memories, ${activeDirectives.length} directives, and ${recallState.reflectText ? "1 Reflect synthesis" : "0 Reflect notes"} (${memoryLevel} memory depth).`,
  });

  // Step 3 & 4 & 5: Analyze previously published content, topics covered, and content gaps
  const historyAnalysis = analyzePublishedHistory(brand, publishedContents);

  steps.push({
    step: 3,
    name: "Analyze Previously Published Content",
    status: "completed",
    summary: `Evaluated ${publishedContents.length} published pieces; top winner: "${historyAnalysis.topWinners[0]?.title ?? "N/A"}" (${historyAnalysis.topWinners[0]?.engagementRate ?? 0}% eng).`,
  });

  steps.push({
    step: 4,
    name: "Identify Topics Already Covered",
    status: "completed",
    summary: `Indexed ${historyAnalysis.topicsCovered.length} covered topics to prevent redundant recommendations.`,
  });

  steps.push({
    step: 5,
    name: "Identify Content Gaps",
    status: "completed",
    summary:
      historyAnalysis.inferredGaps.length > 0
        ? `Detected ${historyAnalysis.inferredGaps.length} underserved pillar/cadence gaps.`
        : "Analyzed pillar balance and audience pain-point coverage.",
  });

  // Step 6: Understand brand tone and target audience
  const brandToneSpec = `Technical: ${brand.tone.technicalVsAccessible}/100, Bold: ${brand.tone.boldVsMeasured}/100, Data-Driven: ${brand.tone.storyVsData}/100, Concise: ${brand.tone.conciseVsDetailed}/100. Preferred terms: ${brand.preferredTerms.join(", ")}. Banned: ${brand.bannedWords.join(", ")}.`;
  const audienceSpec = brand.audienceSegments
    .map(
      (s) =>
        `${s.name} (${s.role}) — Pain points: ${s.painPoints.join("; ")}; Preferred formats: ${s.preferredFormats.join(", ")}`
    )
    .join(" | ");

  steps.push({
    step: 6,
    name: "Synthesize Brand Tone & Target Audience",
    status: "completed",
    summary: `Aligned strategy with ${brand.audienceSegments.length} target personas and ${activeDirectives.length} Hindsight voice directives.`,
  });

  // Step 7, 8, 9: Recommend strategy, generate personalized content ideas, explain each recommendation
  const combinedPromptContext = recallState.promptString;

  const systemPrompt = `You are an elite AI Content Strategy Agent acting as a marketing strategist for ${brand.name}.
You MUST ground your recommendations in the retrieved Hindsight memories, active directives, and historical content analysis below.
CRITICAL NON-REPETITION RULE:
- Do NOT repeat topics already listed under "TOPICS ALREADY COVERED" unless there is a compelling strategic justification (e.g., repurposing a top-converting blog case study onto a new channel like X, or updating a stale benchmark with new data). If you repurpose, you MUST explicitly explain why in "repetitionJustification"; otherwise set "repetitionJustification" to null.
- Prioritize filling identified content gaps and replicating formats/angles that historically performed well while avoiding anti-patterns that failed.

COMPANY PROFILE:
- Name: ${brand.name} (${brand.industry})
- Tagline: ${brand.tagline}
- Mission: ${brand.mission}
- Content Pillars: ${brand.contentPillars.join(", ")}
- Target Audience: ${audienceSpec}
- Brand Tone & Guardrails: ${brandToneSpec}

ACTIVE HINDSIGHT DIRECTIVES (MUST OBEY):
${activeDirectives.map((d) => `- [${d.name}]: ${d.content}`).join("\n") || "(None yet)"}

HISTORICAL CONTENT ANALYSIS:
- Topics Already Covered:
${historyAnalysis.topicsCovered.map((t) => `  * ${t}`).join("\n") || "  * (None logged yet)"}
- Detected Pillar/Cadence Gaps:
${historyAnalysis.inferredGaps.map((g) => `  * ${g}`).join("\n") || "  * (No stale gaps detected)"}
- Low-ROI Anti-Patterns to Avoid:
${historyAnalysis.lowPerformers.map((p) => `  * "${p.title}" (${p.engagementRate}% eng): ${p.keyTakeaway}`).join("\n") || "  * (None logged)"}

Return ONLY valid JSON matching this exact schema:
{
  "summary": "Executive strategy narrative tailored to memory depth (${memoryLevel}) citing historical wins, gaps, and voice rules.",
  "brandToneSummary": "Concise synthesis of the brand tone & directives enforced.",
  "targetAudienceSummary": "Concise synthesis of target personas addressed.",
  "topicsAlreadyCovered": ["short labels of key covered topics avoided"],
  "identifiedContentGaps": ["3-4 specific content gaps identified"],
  "memoriesUsed": ["3-5 specific facts/metrics recalled from Hindsight that shaped this plan"],
  "plays": [
    {
      "week": 1,
      "platform": "LinkedIn | X | Blog | Newsletter",
      "pillar": "one of the brand pillars",
      "format": "Carousel | Thread | Deep Dive | Case Study | Short Post | Product Update",
      "contentIdea": "Clear, specific personalized content idea title/concept",
      "hookIdea": "Concrete opening hook obeying brand voice",
      "targetAudience": "Specific ICP/persona from company profile",
      "marketingObjective": "Specific funnel/business objective",
      "contentFormat": "Descriptive format & structure (e.g., LinkedIn 6-slide technical carousel)",
      "suggestedKeywords": ["keyword1", "keyword2", "keyword3", "keyword4"],
      "brandVoice": "Exact tone/voice & guardrail notes applied",
      "reasonForRecommendation": "Detailed explanation citing Hindsight memories, past metrics, and gap analysis",
      "expectedBusinessValue": "Quantified or concrete expected business impact",
      "repetitionJustification": null
    }
  ]
}`;

  const idealPlayCount = Math.min(6, Math.max(3, timeframeWeeks));
  const userPrompt = [
    `Business / Marketing Goal: ${goal}`,
    `Timeframe: ${timeframeWeeks} weeks`,
    `Target Channels: ${platforms.join(", ")}`,
    `Memory Maturity: ${memoryLevel} (${retrievedMemories.length} recalled memories)`,
    `Generate ${idealPlayCount} distinct, high-impact, non-repetitive content ideas distributed across weeks 1..${timeframeWeeks} and the target channels.`,
  ].join("\n");

  const responseSchema = {
    type: "object",
    properties: {
      summary: { type: "string" },
      brandToneSummary: { type: "string" },
      targetAudienceSummary: { type: "string" },
      topicsAlreadyCovered: { type: "array", items: { type: "string" } },
      identifiedContentGaps: { type: "array", items: { type: "string" } },
      memoriesUsed: { type: "array", items: { type: "string" } },
      plays: { type: "array" },
    },
    required: ["summary", "identifiedContentGaps", "plays"],
  };

  const generated = await generateWithLlmOrHindsight({
    llmConfig,
    hindsightClient: hindsight,
    bankId,
    systemPrompt,
    userPrompt,
    retrievedPromptContext: combinedPromptContext,
    retrievedMemories,
    responseSchema,
    hindsightOffline: recallState.hindsightOffline,
    offlineFallback: () => {
      const fb = buildOfflineStrategyFallback({
        brand,
        goal,
        timeframeWeeks,
        platforms,
        topicsCovered: historyAnalysis.topicsCovered,
        inferredGaps: historyAnalysis.inferredGaps,
      });
      return {
        text: fb.summary,
        structured: fb as unknown as Record<string, unknown>,
      };
    },
  });

  const isOffline = Boolean(recallState.hindsightOffline || generated.hindsightOffline);
  const hindsightWarning = isOffline
    ? recallState.warning ??
      `Hindsight offline at ${baseUrl}. Generated strategy from SQLite brand profile & published history only — zero Hindsight memories used.`
    : undefined;

  const parsed = generated.structured as {
    summary?: string;
    brandToneSummary?: string;
    targetAudienceSummary?: string;
    topicsAlreadyCovered?: string[];
    identifiedContentGaps?: string[];
    memoriesUsed?: string[];
    plays?: Array<Partial<StrategyPlay>>;
  } | null;

  const normalizedPlays: StrategyPlay[] = (parsed?.plays ?? []).map((p, idx) => {
    const platform: Platform =
      p.platform && ["LinkedIn", "X", "Blog", "Newsletter"].includes(p.platform)
        ? p.platform
        : platforms[idx % platforms.length] ?? "LinkedIn";
    const format: ContentFormat =
      p.format &&
      ["Carousel", "Thread", "Deep Dive", "Case Study", "Short Post", "Product Update"].includes(
        p.format
      )
        ? p.format
        : platform === "LinkedIn"
        ? "Carousel"
        : platform === "X"
        ? "Thread"
        : "Deep Dive";

    const contentIdea = p.contentIdea || p.topic || `Strategic ${platform} play for ${goal}`;
    const reason =
      p.reasonForRecommendation ||
      p.rationale ||
      "Recommended based on Hindsight recall of historical performance and content gap analysis.";

    return {
      id: `play-${Date.now()}-${idx}`,
      week: Number(p.week) || (idx % timeframeWeeks) + 1,
      platform,
      pillar: p.pillar || brand.contentPillars[idx % brand.contentPillars.length] || "Core Strategy",
      format,
      topic: contentIdea,
      hookIdea: p.hookIdea || `Lead with concrete telemetry for ${brand.name} buyers.`,
      rationale: reason,
      contentIdea,
      targetAudience:
        p.targetAudience || brand.audienceSegments[0]?.name || "Technical Decision Makers",
      marketingObjective: p.marketingObjective || goal,
      contentFormat: p.contentFormat || `${platform} ${format}`,
      suggestedKeywords:
        Array.isArray(p.suggestedKeywords) && p.suggestedKeywords.length > 0
          ? p.suggestedKeywords
          : brand.preferredTerms.slice(0, 4),
      brandVoice:
        p.brandVoice ||
        `Technical (${brand.tone.technicalVsAccessible}/100), Data-driven (${brand.tone.storyVsData}/100)`,
      reasonForRecommendation: reason,
      expectedBusinessValue:
        p.expectedBusinessValue || "Higher ICP engagement and qualified product pipeline",
      repetitionJustification: p.repetitionJustification ?? null,
      addedToCalendar: false,
    };
  });

  steps.push(
    {
      step: 7,
      name: "Recommend Content Strategy",
      status: "completed",
      summary: `Formulated ${timeframeWeeks}-week strategy across ${platforms.join(", ")} using ${generated.usedProvider}.`,
    },
    {
      step: 8,
      name: "Generate Personalized Content Ideas",
      status: "completed",
      summary: `Produced ${normalizedPlays.length} non-repetitive ideas with audience, keywords, voice, and business value.`,
    },
    {
      step: 9,
      name: "Explain Recommendation Rationale",
      status: "completed",
      summary: `Attached memory citations and gap rationale to every recommended idea.`,
    }
  );

  const strategySummary = parsed?.summary || generated.text;
  const identifiedGaps =
    parsed?.identifiedContentGaps && parsed.identifiedContentGaps.length > 0
      ? parsed.identifiedContentGaps
      : historyAnalysis.inferredGaps;

  // Step 10: Save useful new information to Hindsight (if online)
  const ideasDigest = normalizedPlays
    .map(
      (pl) =>
        `- [Week ${pl.week} ${pl.platform} ${pl.format}] "${pl.contentIdea}" | Audience: ${pl.targetAudience} | Objective: ${pl.marketingObjective} | Keywords: ${pl.suggestedKeywords.join(", ")} | Why: ${pl.reasonForRecommendation}`
    )
    .join("\n");

  const retainAttempt = isOffline
    ? { ok: false, warning: hindsightWarning }
    : await safeRetainOperation(
        () =>
          hindsight.retainBatch(bankId, [
            {
              content: `AI Content Strategy Generated (${new Date().toISOString().slice(0, 10)}) for goal "${goal}" (${timeframeWeeks} weeks, ${platforms.join(", ")}):\nSummary: ${strategySummary}\nIdentified Gaps: ${identifiedGaps.join("; ")}\nRecommended Ideas:\n${ideasDigest}`,
              context: "AI Content Strategy Agent output and gap analysis",
              tags: [
                "strategy",
                "content_gaps",
                "topics_keywords",
                ...platforms.map((p) => p.toLowerCase()),
              ],
              metadata: {
                goal,
                timeframe_weeks: String(timeframeWeeks),
                memory_level: memoryLevel,
                provider: generated.usedProvider,
              },
              timestamp: new Date().toISOString(),
            },
          ]),
        baseUrl
      );

  steps.push({
    step: 10,
    name: "Save New Strategy & Gaps to Hindsight",
    status: retainAttempt.ok ? "completed" : "skipped",
    summary: retainAttempt.ok
      ? `Retained new strategy, ${identifiedGaps.length} gaps, and ${normalizedPlays.length} ideas into Hindsight bank "${bankId}".`
      : `Skipped Hindsight retain (offline) — strategy saved to SQLite database only.`,
  });

  const strategy: ContentStrategy = {
    id: `strat-${Date.now()}`,
    goal,
    timeframeWeeks,
    targetPlatforms: platforms,
    summary: strategySummary,
    brandToneSummary: parsed?.brandToneSummary || brandToneSpec,
    targetAudienceSummary: parsed?.targetAudienceSummary || audienceSpec,
    topicsAlreadyCovered:
      parsed?.topicsAlreadyCovered && parsed.topicsAlreadyCovered.length > 0
        ? parsed.topicsAlreadyCovered
        : historyAnalysis.topicsCovered.slice(0, 6),
    identifiedContentGaps: identifiedGaps,
    memoriesUsed: isOffline
      ? []
      : parsed?.memoriesUsed && parsed.memoriesUsed.length > 0
      ? parsed.memoriesUsed
      : retrievedMemories.slice(0, 5).map((m) => m.text),
    retrievedMemories: isOffline ? [] : retrievedMemories,
    memoryMaturity: {
      level: memoryLevel,
      recalledCount: isOffline ? 0 : retrievedMemories.length,
      directivesCount: isOffline ? 0 : activeDirectives.length,
      postsAnalyzed: publishedContents.length,
      note: isOffline
        ? "Hindsight is offline — 0 Hindsight memories were recalled. Strategy uses SQLite brand profile & local content metrics only."
        : memoryLevel === "Cold Start"
        ? "Limited historical memories in Hindsight—recommendations will sharpen as you retain more posts and feedback."
        : memoryLevel === "Developing"
        ? "Growing memory bank—strategy blends brand profile with initial performance and feedback signals."
        : "Mature Hindsight memory—strategy is deeply calibrated by historical ROI, gaps, and learned voice rules.",
    },
    agentSteps: steps,
    usedProvider: generated.usedProvider,
    hindsightOffline: isOffline,
    hindsightWarning: retainAttempt.warning ?? hindsightWarning,
    plays: normalizedPlays,
    createdAt: new Date().toISOString().slice(0, 10),
  };

  return {
    strategy,
    retrievedMemories: isOffline ? [] : retrievedMemories,
    usedProvider: generated.usedProvider,
  };
}
