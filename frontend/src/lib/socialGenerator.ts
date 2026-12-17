import type { HindsightClient } from "@vectorize-io/hindsight-client";
import {
  DEFAULT_CLOUD_HINDSIGHT_URL,
  safeRecallWorkflowContext,
} from "./hindsightServer";
import { generateWithLlmOrHindsight, type LlmConfig } from "./llmProvider";
import { buildOfflineSocialFallback } from "./offlineFallback";
import type {
  BrandProfile,
  Platform,
  PublishedContent,
  SocialGenerationResult,
  SocialGenerationTarget,
} from "@/types/marketing";

export interface SocialGeneratorInput {
  hindsight: HindsightClient;
  baseUrl?: string;
  bankId: string;
  llmConfig: LlmConfig;
  brand: BrandProfile;
  publishedContents: PublishedContent[];
  target: SocialGenerationTarget;
  topic: string;
  targetAudience: string;
  objective: string;
}

function targetToPlatform(target: SocialGenerationTarget): Platform {
  switch (target) {
    case "LinkedIn Post":
      return "LinkedIn";
    case "Instagram Caption":
      return "Instagram";
    case "X Post":
      return "X";
    case "Facebook Post":
      return "Facebook";
    case "Marketing Campaign Ideas":
      return "LinkedIn";
  }
}

function channelFormattingGuide(target: SocialGenerationTarget): string {
  switch (target) {
    case "LinkedIn Post":
      return "Professional B2B LinkedIn post (120-220 words): sharp metric/insight hook on line 1, scannable short paragraphs or numbered takeaways, soft technical CTA, 3-5 relevant hashtags.";
    case "Instagram Caption":
      return "Engaging Instagram caption (80-150 words): scroll-stopping first line, clear visual/carousel slide context, relatable story/insight for the audience, clear save/share CTA, and 5-8 targeted hashtags.";
    case "X Post":
      return "Punchy X (Twitter) post or 3-part micro-thread (strictly concise, high signal-to-noise, concrete numbers or contrarian engineering observation, zero fluff).";
    case "Facebook Post":
      return "Conversational yet authoritative Facebook community post (90-160 words): clear problem-solution framing, discussion prompt in the closing question to spark comments.";
    case "Marketing Campaign Ideas":
      return "3 cohesive multi-channel marketing campaign concepts, each with Campaign Name, Core Angle, Channel Mix (LinkedIn/Instagram/X/Facebook), Hero Hook, and Success Metric.";
  }
}

export async function runSocialContentGenerator(
  input: SocialGeneratorInput
): Promise<SocialGenerationResult> {
  const {
    hindsight,
    baseUrl = DEFAULT_CLOUD_HINDSIGHT_URL,
    bankId,
    llmConfig,
    brand,
    publishedContents,
    target,
    topic,
    targetAudience,
    objective,
  } = input;

  const platform = targetToPlatform(target);

  // 1. Safely retrieve brand tone, target audience, published posts, patterns & directives from Hindsight
  const recallState = await safeRecallWorkflowContext({
    client: hindsight,
    baseUrl,
    bankId,
    brandName: brand.name,
    ensureBank: true,
    queries: [
      {
        query: `${brand.name} brand voice tone style guidelines target audience ${targetAudience} user preferences feedback rules`,
        maxTokens: 1800,
      },
      {
        query: `previously published ${platform} posts "${topic}" successful messaging patterns strategies that worked and did not work user feedback`,
        maxTokens: 2200,
      },
    ],
  });

  const retrievedMemories = recallState.memories;
  const activeDirectives = recallState.activeDirectives;

  const coveredTitles = publishedContents
    .slice(0, 12)
    .map((p) => `- [${p.platform} ${p.format}] "${p.title}" (${p.engagementRate}% eng)`);

  const combinedMemoryContext = recallState.promptString;

  const systemPrompt = `You are the Social Media Content Generation Agent for ${brand.name} (${brand.industry}).
You will produce BOTH:
1. "genericBaselineContent": What a generic, stateless AI copywriter (with NO Hindsight memory, NO brand voice rules, NO audience insights, NO performance history) would write for "${topic}" on ${target}. Keep it typical generic marketing copy so the contrast is clear.
2. "personalizedContent": A tailored ${target} using the company profile, previously published history, and any retrieved Hindsight memories & directives below. If Hindsight is offline, rely strictly on the SQLite company profile and never claim Hindsight memories were recalled.

CHANNEL FORMAT REQUIREMENTS (${target}):
${channelFormattingGuide(target)}

COMPANY PROFILE CONTEXT:
- Brand: ${brand.name} — "${brand.tagline}"
- Tone Sliders: Technical ${brand.tone.technicalVsAccessible}/100, Bold ${brand.tone.boldVsMeasured}/100, Data-Driven ${brand.tone.storyVsData}/100, Concise ${brand.tone.conciseVsDetailed}/100
- Preferred Domain Terms: ${brand.preferredTerms.join(", ")}
- Banned Words / Anti-patterns: ${brand.bannedWords.join(", ")}

ACTIVE HINDSIGHT DIRECTIVES (MUST OBEY IN personalizedContent):
${activeDirectives.map((d) => `- [${d.name}]: ${d.content}`).join("\n") || "(None yet)"}

PREVIOUSLY PUBLISHED POSTS (AVOID UNNECESSARY REPETITION):
${coveredTitles.join("\n") || "(None logged yet)"}

Return ONLY valid JSON:
{
  "personalizedContent": "the ${target} ready to publish",
  "genericBaselineContent": "a generic stateless AI post for comparison",
  "hashtagsOrKeywords": ["3-6 relevant hashtags or keywords"],
  "brandVoiceApplied": "1-2 sentences describing exact tone & voice rules enforced",
  "audienceMessagingNotes": "1-2 sentences explaining how messaging speaks specifically to ${targetAudience}",
  "repetitionAvoidanceNote": "1 sentence confirming how this angle differs from previously published posts",
  "differencesHighlighted": [
    "3-4 concise bullet points comparing Generic AI vs. customized post (hook, tone, specificity, guardrails)"
  ]
}`;

  const userPrompt = [
    `Content Type: ${target}`,
    `Topic / Brief: ${topic}`,
    `Target Audience: ${targetAudience}`,
    `Marketing Objective / CTA: ${objective}`,
    `Retrieved Hindsight Memories Count: ${retrievedMemories.length}`,
  ].join("\n");

  const responseSchema = {
    type: "object",
    properties: {
      personalizedContent: { type: "string" },
      genericBaselineContent: { type: "string" },
      hashtagsOrKeywords: { type: "array", items: { type: "string" } },
      brandVoiceApplied: { type: "string" },
      audienceMessagingNotes: { type: "string" },
      repetitionAvoidanceNote: { type: "string" },
      differencesHighlighted: { type: "array", items: { type: "string" } },
    },
    required: ["personalizedContent", "genericBaselineContent", "differencesHighlighted"],
  };

  const generated = await generateWithLlmOrHindsight({
    llmConfig,
    hindsightClient: hindsight,
    bankId,
    systemPrompt,
    userPrompt,
    retrievedPromptContext: combinedMemoryContext,
    retrievedMemories,
    responseSchema,
    hindsightOffline: recallState.hindsightOffline,
    offlineFallback: () => {
      const fb = buildOfflineSocialFallback({
        brand,
        publishedContents,
        target,
        topic,
        targetAudience,
        objective,
      });
      return {
        text: fb.personalizedContent,
        structured: fb as unknown as Record<string, unknown>,
      };
    },
  });

  const isOffline = Boolean(recallState.hindsightOffline || generated.hindsightOffline);
  const hindsightWarning = isOffline
    ? recallState.warning ??
      `Hindsight offline at ${baseUrl}. Generated from SQLite brand profile & local posts only — zero Hindsight memories recalled.`
    : undefined;

  const parsed = generated.structured as {
    personalizedContent?: string;
    genericBaselineContent?: string;
    hashtagsOrKeywords?: string[];
    brandVoiceApplied?: string;
    audienceMessagingNotes?: string;
    repetitionAvoidanceNote?: string;
    differencesHighlighted?: string[];
  } | null;

  const personalizedContent = parsed?.personalizedContent?.trim() || generated.text;
  const genericBaselineContent =
    parsed?.genericBaselineContent?.trim() ||
    `Excited to share our latest insights on ${topic}! In today's fast-changing world, ${brand.name} helps businesses unlock new possibilities and achieve better results. Learn more and get started today!`;

  return {
    id: `soc-${Date.now()}`,
    target,
    platform,
    topic,
    targetAudience,
    objective,
    personalizedContent,
    genericBaselineContent,
    hashtagsOrKeywords:
      Array.isArray(parsed?.hashtagsOrKeywords) && parsed.hashtagsOrKeywords.length > 0
        ? parsed.hashtagsOrKeywords
        : brand.preferredTerms.slice(0, 4),
    brandVoiceApplied:
      parsed?.brandVoiceApplied ||
      (isOffline
        ? `Hindsight offline — matched SQLite tone calibration (${brand.tone.technicalVsAccessible}/100 technical, ${brand.tone.storyVsData}/100 data-driven) with 0 Hindsight directives.`
        : `Matched ${brand.name} tone calibration (${brand.tone.technicalVsAccessible}/100 technical, ${brand.tone.storyVsData}/100 data-driven) and ${activeDirectives.length} active Hindsight directives.`),
    audienceMessagingNotes:
      parsed?.audienceMessagingNotes ||
      `Tailored specifically for ${targetAudience} addressing their operational pain points.`,
    repetitionAvoidanceNote:
      parsed?.repetitionAvoidanceNote ||
      `Checked against ${publishedContents.length} previously published pieces to ensure a fresh angle.`,
    differencesHighlighted:
      Array.isArray(parsed?.differencesHighlighted) &&
      parsed.differencesHighlighted.length > 0
        ? parsed.differencesHighlighted
        : [
            "Generic post uses broad marketing clichés; customized post applies SQLite brand rules and domain vocabulary.",
            "Post tailors pain points and proof points directly to the selected target audience.",
            "Post avoids previously covered angles from local history.",
          ],
    retrievedMemories: isOffline ? [] : retrievedMemories,
    activeDirectives: isOffline ? [] : activeDirectives,
    missingMemories: isOffline || retrievedMemories.length === 0,
    hindsightOffline: isOffline,
    hindsightWarning,
    usedProvider: generated.usedProvider,
    createdAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}
