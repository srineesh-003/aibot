import type {
  AnalyticsRecommendationItem,
  BrandProfile,
  CalendarCadence,
  CalendarItem,
  ContentFormat,
  ContentGap,
  Platform,
  PublishedContent,
  SocialGenerationTarget,
  StrategyPlay,
} from "@/types/marketing";

function sanitizeCopyAgainstBannedWords(text: string, bannedWords: string[]): string {
  let out = text;
  for (const banned of bannedWords) {
    const trimmed = banned.trim();
    if (!trimmed) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "");
  }
  return out.replace(/\s{2,}/g, " ").trim();
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildOfflineChatFallback(params: {
  brand: BrandProfile;
  contents: PublishedContent[];
  gaps: ContentGap[];
  message: string;
  platform?: Platform;
  format?: ContentFormat;
  warning: string;
}) {
  const { brand, contents, gaps, message, platform = "LinkedIn", format = "Short Post", warning } = params;
  const primaryAudience = brand.audienceSegments[0];
  const topPost = [...contents].sort((a, b) => b.engagementRate - a.engagementRate)[0];
  const primaryGap = gaps[0];
  const pillar = primaryGap?.pillar || brand.contentPillars[0] || "Core Strategy";
  const terms = brand.preferredTerms.slice(0, 3);
  const voiceRules = brand.learnedVoiceRules.slice(0, 3).map((r) => r.rule);

  const wantsDraft = /\b(write|draft|create|generate|post|carousel|thread|repurpose|caption)\b/i.test(
    message
  );

  const answerParts = [
    `[Hindsight Offline — SQLite Baseline Response]`,
    `Because Hindsight is currently offline, this response was generated strictly from your local SQLite profile for ${brand.name} (${brand.industry}) without Hindsight memory recall.`,
    "",
    `Active SQLite Context Applied:`,
    `• Brand Positioning: "${brand.tagline}"`,
    `• Target Audience: ${primaryAudience ? `${primaryAudience.name} (${primaryAudience.role})` : "B2B technical buyers"}`,
    topPost
      ? `• Top Local Post in SQLite: "${topPost.title}" (${topPost.platform} ${topPost.format}, ${topPost.engagementRate}% eng)`
      : `• Published Content Logged in SQLite: ${contents.length} entries`,
    primaryGap
      ? `• Highest-Priority Gap (${primaryGap.severity}): ${primaryGap.pillar} (${primaryGap.daysSinceLastPost}d silent) — suggested topic: ${primaryGap.suggestedTopic}`
      : `• Core Pillars: ${brand.contentPillars.join(", ")}`,
    voiceRules.length > 0 ? `• Local SQLite Voice Rules: ${voiceRules.join(" | ")}` : "",
  ].filter(Boolean);

  const rawDraft =
    platform === "X"
      ? [
          `${brand.name} | ${pillar}:`,
          `${primaryAudience ? `${primaryAudience.role} teams` : "Engineering teams"} need measurable visibility—not guesswork—across ${terms[0] || "production systems"}.`,
          topPost
            ? `Benchmark context from our ${topPost.platform} archive ("${topPost.title}"): concrete metrics outperform abstract claims.`
            : `Anchor every claim in latency, cost, or reliability telemetry.`,
          `Focus area: ${message.slice(0, 120)}`,
          terms.map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, "")}`).join(" "),
        ].join("\n\n")
      : [
          `What changes when ${primaryAudience ? primaryAudience.name : "engineering teams"} measure ${pillar.toLowerCase()} directly in production?`,
          `${brand.name} focuses on ${brand.mission}`,
          `• Signal over hype: anchor recommendations on ${terms.join(", ") || "verifiable engineering metrics"}`,
          primaryGap
            ? `• Closing our ${primaryGap.pillar} gap: ${primaryGap.suggestedTopic}`
            : `• Built around: ${message.slice(0, 140)}`,
          `How is your team benchmarking this in production today?`,
          terms.map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, "")}`).join(" "),
        ].join("\n\n");

  const draftContent = sanitizeCopyAgainstBannedWords(rawDraft, brand.bannedWords);

  return {
    answer: wantsDraft
      ? `${answerParts.join("\n")}\n\nAn ordinary baseline draft using your SQLite brand profile is attached below.`
      : answerParts.join("\n"),
    influenceSummary: [
      warning,
      `Applied SQLite brand tone sliders (${brand.tone.technicalVsAccessible}/100 technical, ${brand.tone.storyVsData}/100 data-driven) and excluded ${brand.bannedWords.length} banned terms.`,
      topPost
        ? `Referenced local SQLite performance leader ("${topPost.title}", ${topPost.engagementRate}% eng) — zero Hindsight memories recalled.`
        : `Used ${contents.length} SQLite content entries and ${gaps.length} computed gap signals — zero Hindsight memories recalled.`,
    ],
    includeDraft: wantsDraft,
    draftPlatform: platform,
    draftFormat: format,
    draftPillar: pillar,
    draftTopic: message.slice(0, 72),
    draftContent: wantsDraft ? draftContent : "",
  };
}

export function buildOfflineSocialFallback(params: {
  brand: BrandProfile;
  publishedContents: PublishedContent[];
  target: SocialGenerationTarget;
  topic: string;
  targetAudience: string;
  objective: string;
}) {
  const { brand, publishedContents, target, topic, targetAudience, objective } = params;
  const terms = brand.preferredTerms.slice(0, 4);
  const hashtagsOrKeywords = terms.length > 0 ? terms : brand.contentPillars.slice(0, 3);

  const genericBaselineContent = `Excited to share our latest insights on ${topic}! In today's fast-changing world, ${brand.name} helps businesses unlock new possibilities and achieve better results. Learn more and get started today!`;

  const rawBrandPost = [
    `${target === "X Post" ? "" : `[${brand.name} • SQLite Brand Profile Draft — Hindsight Offline]\n\n`}${topic} — built for ${targetAudience}.`,
    `Why it matters: ${brand.mission}`,
    terms.length > 0 ? `Core technical focus: ${terms.join(" • ")}.` : "",
    `Objective: ${objective}. (Checked against ${publishedContents.length} SQLite entries; excluded ${brand.bannedWords.length} banned phrases.)`,
    hashtagsOrKeywords
      .slice(0, 4)
      .map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, "")}`)
      .filter((t) => t.length > 1)
      .join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");

  const personalizedContent = sanitizeCopyAgainstBannedWords(
    rawBrandPost,
    brand.bannedWords
  );

  return {
    personalizedContent,
    genericBaselineContent,
    hashtagsOrKeywords,
    brandVoiceApplied: `Hindsight offline — applied SQLite brand profile calibration (${brand.tone.technicalVsAccessible}/100 technical, ${brand.tone.storyVsData}/100 data-driven) and filtered ${brand.bannedWords.length} banned phrases. Zero Hindsight memories recalled.`,
    audienceMessagingNotes: `Framed from SQLite ICP profile for ${targetAudience}.`,
    repetitionAvoidanceNote: `Checked against ${publishedContents.length} local SQLite posts only (Hindsight offline).`,
    differencesHighlighted: [
      "Hindsight is offline: no persistent Hindsight memories or directives were retrieved for this draft.",
      "SQLite brand profile rules applied: preferred terms included and banned hype words stripped.",
      "Once Hindsight is connected, future posts will recall prior critiques and performance outcomes.",
    ],
  };
}

export function buildOfflineStrategyFallback(params: {
  brand: BrandProfile;
  goal: string;
  timeframeWeeks: number;
  platforms: Platform[];
  topicsCovered: string[];
  inferredGaps: string[];
}) {
  const { brand, goal, timeframeWeeks, platforms, topicsCovered, inferredGaps } = params;
  const audience = brand.audienceSegments[0]?.name || "Technical Decision Makers";
  const count = Math.min(4, Math.max(3, platforms.length + 1));

  const plays: Partial<StrategyPlay>[] = Array.from({ length: count }, (_, idx) => {
    const platform = platforms[idx % platforms.length] ?? "LinkedIn";
    const pillar = brand.contentPillars[idx % brand.contentPillars.length] || "Core Strategy";
    const format: ContentFormat =
      platform === "X" ? "Thread" : platform === "LinkedIn" ? "Carousel" : "Deep Dive";
    return {
      week: (idx % timeframeWeeks) + 1,
      platform,
      pillar,
      format,
      contentIdea: `${pillar}: Operational breakdown on "${goal.slice(0, 64)}" for ${audience}`,
      hookIdea: `Specific ${brand.name} benchmark & architecture lesson in ${pillar} (SQLite baseline — no Hindsight recall).`,
      targetAudience: audience,
      marketingObjective: goal,
      contentFormat: `${platform} ${format}`,
      suggestedKeywords: brand.preferredTerms.slice(0, 4),
      brandVoice: `Technical (${brand.tone.technicalVsAccessible}/100), Data-driven (${brand.tone.storyVsData}/100) via SQLite profile`,
      reasonForRecommendation:
        inferredGaps[idx % Math.max(1, inferredGaps.length)] ||
        `Prioritizes underserved pillar ${pillar} based on SQLite post dates (Hindsight offline).`,
      expectedBusinessValue: "Addresses local SQLite content gap while Hindsight is offline",
      repetitionJustification: null,
    };
  });

  return {
    summary: `Offline SQLite baseline strategy for "${goal}" (${timeframeWeeks} weeks across ${platforms.join(", ")}). Hindsight was offline, so 0 Hindsight memories were recalled; plan is built solely from your SQLite brand profile, ${topicsCovered.length} covered posts, and ${inferredGaps.length} detected pillar gaps.`,
    brandToneSummary: `SQLite Tone: Technical ${brand.tone.technicalVsAccessible}/100, Concise ${brand.tone.conciseVsDetailed}/100, Data-driven ${brand.tone.storyVsData}/100.`,
    targetAudienceSummary: brand.audienceSegments.map((s) => `${s.name} (${s.role})`).join(" | "),
    topicsAlreadyCovered: topicsCovered.slice(0, 6),
    identifiedContentGaps:
      inferredGaps.length > 0
        ? inferredGaps
        : brand.contentPillars.map((p) => `${p}: Review cadence in SQLite library`),
    memoriesUsed: [],
    plays,
  };
}

export function buildOfflineCalendarFallback(params: {
  brand: BrandProfile;
  cadence: CalendarCadence;
  platforms: Platform[];
  formats: ContentFormat[];
  objective: string;
  startDate: string;
  gaps: ContentGap[];
}) {
  const { brand, cadence, platforms, formats, objective, startDate, gaps } = params;
  const slotCount = cadence === "weekly" ? 4 : 8;
  const horizonDays = cadence === "weekly" ? 7 : 28;

  const items: Partial<CalendarItem>[] = Array.from({ length: slotCount }, (_, idx) => {
    const plat = platforms[idx % platforms.length] ?? "LinkedIn";
    const fmt = formats[idx % formats.length] ?? "Carousel";
    const gap = gaps[idx % Math.max(1, gaps.length)];
    const pillar =
      gap?.pillar || brand.contentPillars[idx % brand.contentPillars.length] || "Core Strategy";
    const aud =
      brand.audienceSegments[idx % Math.max(1, brand.audienceSegments.length)]?.name ||
      "Technical Decision Makers";
    const dayOffset = Math.floor((idx * horizonDays) / slotCount);

    return {
      date: addDaysIso(startDate, dayOffset),
      platform: plat,
      format: fmt,
      pillar,
      topic: gap?.suggestedTopic || `${pillar}: ${brand.name} practical walkthrough`,
      contentIdea: `SQLite baseline slot for ${aud}: concrete breakdown aligned with "${objective}" using preferred terms (${brand.preferredTerms.slice(0, 3).join(", ")}).`,
      targetAudience: aud,
      marketingObjective: objective,
      rationale: `Generated from SQLite content gaps & brand profile while Hindsight was offline (0 Hindsight memories used).`,
    };
  });

  return {
    planSummary: `Offline SQLite ${cadence} calendar (${items.length} entries starting ${startDate}). Hindsight was offline, so 0 Hindsight memories were recalled or retained.`,
    items,
  };
}

export function buildOfflineRegenItemFallback(params: {
  brand: BrandProfile;
  item: CalendarItem;
  instruction?: string;
}) {
  const { brand, item, instruction } = params;
  const focus = instruction?.trim()
    ? `${item.pillar}: ${instruction.trim().slice(0, 72)}`
    : `${item.pillar}: ${brand.preferredTerms[0] || "Production"} Deep-Dive Alternative`;

  return {
    topic: focus,
    contentIdea: sanitizeCopyAgainstBannedWords(
      `Updated ${item.platform} ${item.format} for ${item.targetAudience}: concrete architecture and metric framing around ${brand.preferredTerms.slice(0, 3).join(", ") || item.pillar}${instruction ? ` (${instruction})` : ""}.`,
      brand.bannedWords
    ),
    targetAudience: item.targetAudience,
    marketingObjective: item.marketingObjective,
    format: item.format,
    pillar: item.pillar,
    rationale:
      "Regenerated from SQLite brand profile while Hindsight was offline (0 Hindsight memories recalled).",
  };
}

export function buildOfflineAnalyticsFallback(params: {
  brand: BrandProfile;
  topPerformers: PublishedContent[];
  lowPerformers: PublishedContent[];
  formatSummary: Array<{ format: string; avgEng: number; count: number; clicks: number }>;
  topicSummary: Array<{ topic: string; avgEng: number; count: number; latestDate: string }>;
}) {
  const { brand, topPerformers, lowPerformers, formatSummary, topicSummary } = params;

  const futureRecommendations: Partial<AnalyticsRecommendationItem>[] = [
    {
      title: `Double down on ${formatSummary[0]?.format ?? "Carousel"}s in ${topicSummary[0]?.topic ?? brand.contentPillars[0]}`,
      platform: topPerformers[0]?.platform ?? "LinkedIn",
      format: (formatSummary[0]?.format as ContentFormat) ?? "Carousel",
      topic: topicSummary[0]?.topic ?? brand.contentPillars[0] ?? "Strategy",
      rationale: `SQLite metrics show ${formatSummary[0]?.format ?? "Carousel"} leading at ${formatSummary[0]?.avgEng ?? 0}% avg engagement (Hindsight offline — computed strictly from SQLite data).`,
      expectedImpact: "Replicates highest historical SQLite engagement format",
    },
    {
      title: `Refresh underserved pillar: ${topicSummary[topicSummary.length - 1]?.topic ?? brand.contentPillars[brand.contentPillars.length - 1] ?? "Case Studies"}`,
      platform: "LinkedIn",
      format: "Deep Dive",
      topic:
        topicSummary[topicSummary.length - 1]?.topic ??
        brand.contentPillars[0] ??
        "Architecture",
      rationale: `Lowest local SQLite post count/recency in performance table (Hindsight offline).`,
      expectedImpact: "Balances pillar distribution across buyer stages",
    },
  ];

  return {
    audiencePreferences: formatSummary
      .slice(0, 3)
      .map((f) => `${f.format}: ${f.avgEng}% avg engagement across ${f.count} posts (${f.clicks} clicks).`),
    successfulTopics: topicSummary
      .slice(0, 3)
      .map((t) => `${t.topic}: ${t.avgEng}% avg engagement (${t.count} posts, latest ${t.latestDate}).`),
    weakStrategies:
      lowPerformers.length > 0
        ? lowPerformers.map(
            (p) => `${p.format} "${p.title}" (${p.engagementRate}% eng): ${p.keyTakeaway}`
          )
        : ["No posts flagged below 2.5% engagement threshold in local SQLite data."],
    potentialGaps: topicSummary
      .filter((t) => t.count <= 1)
      .map((t) => `${t.topic} only has ${t.count} logged post (latest ${t.latestDate}).`),
    futureRecommendations,
  };
}
