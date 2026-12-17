import { NextResponse } from "next/server";
import {
  computeDynamicGapsFromDb,
  getBrandById,
  insertChatMessageInDb,
  insertRetrievalLogInDb,
  listContentsInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
  safeRecallWorkflowContext,
} from "@/lib/hindsightServer";
import { generateWithLlmOrHindsight, resolveLlmConfig } from "@/lib/llmProvider";
import { buildOfflineChatFallback } from "@/lib/offlineFallback";
import { assertSameOrigin, checkRateLimit, clampString } from "@/lib/security";
import type { ChatMessage, ContentFormat, Platform } from "@/types/marketing";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "agent_chat", 30, 60_000);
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
      message: string;
      platform?: Platform;
      format?: ContentFormat;
    };

    const cleanMessage = clampString(body.message, 4000);
    if (!cleanMessage) {
      return NextResponse.json({ ok: false, error: "Message is required" }, { status: 400 });
    }

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const gaps = computeDynamicGapsFromDb(brand.id);
    // Enforce per-brand Hindsight bank isolation
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    const hindsight = createHindsightClient(config);
    const llmConfig = resolveLlmConfig();

    const nowTime = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: "user",
      content: body.message.trim(),
      timestamp: nowTime,
    };
    insertChatMessageInDb(brand.id, userMsg);

    // 1. Safely retrieve relevant memories from Hindsight BEFORE generating (never crashes if offline)
    const recallQuery = `${body.message} ${body.platform ?? ""} ${brand.name} brand identity voice tone target audience past content performance feedback preferences strategies`;
    const recallState = await safeRecallWorkflowContext({
      client: hindsight,
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      brandName: brand.name,
      ensureBank: false,
      queries: [{ query: recallQuery, maxTokens: 2800 }],
    });

    if (!recallState.hindsightOffline) {
      insertRetrievalLogInDb(brand.id, {
        id: `ret-${Date.now()}`,
        timestamp: nowTime,
        sourceModule: "AI Marketing Chat",
        query: body.message.trim(),
        recalledCount: recallState.memories.length,
        memories: recallState.memories,
      });
    }

    const activeDirectives = recallState.activeDirectives;
    const directiveBlock =
      activeDirectives.length > 0
        ? activeDirectives.map((d) => `- [${d.name}]: ${d.content}`).join("\n")
        : "(No active directives yet)";

    const sqliteContextBlock = [
      `Brand: ${brand.name} — "${brand.tagline}" (${brand.industry})`,
      `Mission: ${brand.mission}`,
      `Content Pillars: ${brand.contentPillars.join(", ")}`,
      `Target Audience: ${brand.audienceSegments.map((s) => `${s.name} (${s.role})`).join(", ")}`,
      `Tone Sliders: Technical ${brand.tone.technicalVsAccessible}/100, Bold ${brand.tone.boldVsMeasured}/100, Data-Driven ${brand.tone.storyVsData}/100, Concise ${brand.tone.conciseVsDetailed}/100`,
      `Preferred Terms: ${brand.preferredTerms.join(", ")}`,
      `Banned Words: ${brand.bannedWords.join(", ")}`,
      `SQLite Published Content (${contents.length}): ${contents
        .slice(0, 6)
        .map((c) => `"${c.title}" (${c.platform} ${c.format}, ${c.engagementRate}% eng)`)
        .join(" | ")}`,
    ].join("\n");

    const systemPrompt = `You are Marketing Memory AI, an expert B2B marketing content strategy agent for ${brand.name} (${brand.industry}).
You MUST obey all active Hindsight directives and ground your answer in the brand profile and retrieved memories below.
If Hindsight is offline or memories are missing, state clearly that no Hindsight memories were recalled and rely only on the SQLite brand profile & content history. Never invent fake memories or metrics.

SQLITE BRAND PROFILE & CONTENT HISTORY:
${sqliteContextBlock}

ACTIVE HINDSIGHT DIRECTIVES (Hard Rules):
${directiveBlock}

Return a valid JSON object with keys:
- "answer": string (concise strategic response explaining your reasoning)
- "influenceSummary": array of strings (2-4 bullet points explaining what shaped tone, hook, topic, or format)
- "includeDraft": boolean (true if the user asked to write, draft, generate, or repurpose content)
- "draftPlatform": "LinkedIn" | "Instagram" | "X" | "Facebook" | "Blog" | "Newsletter"
- "draftFormat": "Carousel" | "Thread" | "Deep Dive" | "Case Study" | "Short Post" | "Product Update"
- "draftPillar": string
- "draftTopic": string
- "draftContent": string (the full ready-to-publish draft obeying all brand voice rules, or "" if includeDraft is false)`;

    const userPrompt = [
      body.platform ? `Preferred target channel: ${body.platform}` : "",
      body.format ? `Preferred format: ${body.format}` : "",
      `User prompt: ${body.message}`,
    ]
      .filter(Boolean)
      .join("\n");

    const responseSchema = {
      type: "object",
      properties: {
        answer: { type: "string" },
        influenceSummary: { type: "array", items: { type: "string" } },
        includeDraft: { type: "boolean" },
        draftPlatform: { type: "string" },
        draftFormat: { type: "string" },
        draftPillar: { type: "string" },
        draftTopic: { type: "string" },
        draftContent: { type: "string" },
      },
      required: ["answer", "influenceSummary", "includeDraft"],
    };

    const offlineWarningText =
      recallState.warning ??
      `Hindsight offline at ${config.baseUrl}. Generated using SQLite brand profile & content history only — zero Hindsight memories were recalled or used.`;

    const generated = await generateWithLlmOrHindsight({
      llmConfig,
      hindsightClient: hindsight,
      bankId: config.bankId,
      systemPrompt,
      userPrompt,
      retrievedPromptContext: recallState.promptString,
      retrievedMemories: recallState.memories,
      responseSchema,
      hindsightOffline: recallState.hindsightOffline,
      offlineFallback: () => {
        const fb = buildOfflineChatFallback({
          brand,
          contents,
          gaps,
          message: body.message.trim(),
          platform: body.platform,
          format: body.format,
          warning: offlineWarningText,
        });
        return {
          text: fb.answer,
          structured: fb as unknown as Record<string, unknown>,
        };
      },
    });

    const isOffline = Boolean(recallState.hindsightOffline || generated.hindsightOffline);
    const finalWarning = isOffline
      ? recallState.warning ??
        `Hindsight offline at ${config.baseUrl}. Generated using SQLite brand profile & content history only — zero Hindsight memories were recalled or used.`
      : undefined;

    const parsed = generated.structured as {
      answer?: string;
      influenceSummary?: string[];
      includeDraft?: boolean;
      draftPlatform?: Platform;
      draftFormat?: ContentFormat;
      draftPillar?: string;
      draftTopic?: string;
      draftContent?: string;
    } | null;

    const answerText = parsed?.answer || generated.text;
    const includeDraft = Boolean(parsed?.includeDraft && parsed?.draftContent?.trim());
    const influenceSummary = isOffline
      ? [
          finalWarning!,
          `Applied SQLite brand profile (${brand.name}) and ${contents.length} local content records — zero Hindsight memories used.`,
        ]
      : parsed?.influenceSummary && parsed.influenceSummary.length > 0
      ? parsed.influenceSummary
      : recallState.memories.length > 0
      ? [
          `Retrieved ${recallState.memories.length} relevant memories from Hindsight bank "${config.bankId}" prior to generation.`,
          activeDirectives.length > 0
            ? `Enforced ${activeDirectives.length} active Hindsight voice/preference directives.`
            : "Applied recalled brand context and performance history.",
        ]
      : ["No matching memories found in Hindsight yet; generated baseline response."];

    const assistantMsg: ChatMessage = {
      id: `msg-${Date.now()}-a`,
      role: "assistant",
      content: answerText,
      timestamp: nowTime,
      usedProvider: generated.usedProvider,
      missingMemories: recallState.memories.length === 0,
      hindsightOffline: isOffline,
      hindsightWarning: finalWarning,
      influenceSummary,
      retrievedMemories: isOffline ? [] : recallState.memories,
      activeDirectives: isOffline ? [] : activeDirectives,
      draft: includeDraft
        ? {
            platform: (parsed?.draftPlatform as Platform) || body.platform || "LinkedIn",
            format: (parsed?.draftFormat as ContentFormat) || body.format || "Carousel",
            pillar: parsed?.draftPillar || brand.contentPillars[0] || "Brand Strategy",
            topic: parsed?.draftTopic || body.message.slice(0, 72),
            content: parsed?.draftContent || "",
          }
        : undefined,
    };

    insertChatMessageInDb(brand.id, assistantMsg);

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      hindsightOffline: isOffline,
      hindsightWarning: finalWarning,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
