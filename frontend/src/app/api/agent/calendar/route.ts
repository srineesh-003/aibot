import { NextResponse } from "next/server";
import {
  appendLearnedVoiceRuleInDb,
  computeDynamicGapsFromDb,
  enqueuePendingHindsightSyncInDb,
  getBrandById,
  insertFeedbackEventInDb,
  insertRetrievalLogInDb,
  listContentsInDb,
  replacePlannedCalendarItemsInDb,
  updateCalendarItemInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
  safeRecallWorkflowContext,
  safeRetainOperation,
} from "@/lib/hindsightServer";
import { generateWithLlmOrHindsight, resolveLlmConfig } from "@/lib/llmProvider";
import {
  buildOfflineCalendarFallback,
  buildOfflineRegenItemFallback,
} from "@/lib/offlineFallback";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";
import type {
  CalendarCadence,
  CalendarItem,
  ContentFormat,
  Platform,
} from "@/types/marketing";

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

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "agent_calendar", 30, 60_000);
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
      mode: "generate_plan" | "regenerate_item" | "save_feedback";
      cadence?: CalendarCadence;
      platforms?: Platform[];
      marketingObjective?: string;
      formats?: ContentFormat[];
      startDate?: string;
      replaceExistingPlanned?: boolean;
      item?: CalendarItem;
      instruction?: string;
      preference?: string;
    };

    const brand = getBrandById(body.brandId);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    const hindsight = createHindsightClient(config);
    const llmConfig = resolveLlmConfig();

    // 1. Save Calendar Preference Feedback to SQLite (+ Hindsight if online)
    if (body.mode === "save_feedback") {
      const pref = body.preference?.trim();
      if (!pref) {
        return NextResponse.json(
          { ok: false, error: "Calendar preference feedback cannot be empty." },
          { status: 400 }
        );
      }

      appendLearnedVoiceRuleInDb(brand.id, pref, "Calendar Preference Feedback", 0.96);
      insertFeedbackEventInDb(brand.id, {
        source: "calendar",
        action: "preference",
        editDistancePct: 0,
        note: pref,
      });

      const retainAttempt = await safeRetainOperation(async () => {
        const retainRes = await hindsight.retain(
          config.bankId,
          `Calendar Scheduling & Content Preference: ${pref}`,
          {
            context: "User feedback on content calendar preferences",
            tags: ["calendar_preferences", "user_preferences", "user_feedback", "brand_voice"],
            timestamp: new Date().toISOString(),
          }
        );

        const directive = await hindsight.createDirective(
          config.bankId,
          `Calendar Preference (${new Date().toISOString().slice(0, 10)})`,
          pref,
          {
            priority: 92,
            isActive: true,
            tags: ["calendar_preferences", "user_preferences"],
          }
        );
        return { retainRes, directiveCreated: directive.name };
      }, config.baseUrl);

      if (!retainAttempt.ok) {
        enqueuePendingHindsightSyncInDb(brand.id, "retain", {
          content: `Calendar Scheduling & Content Preference: ${pref}`,
          context: "User feedback on content calendar preferences",
          tags: ["calendar_preferences", "user_preferences", "user_feedback", "brand_voice"],
        });
        enqueuePendingHindsightSyncInDb(brand.id, "directive", {
          name: `Calendar Preference (${new Date().toISOString().slice(0, 10)})`,
          content: pref,
          priority: 92,
          tags: ["calendar_preferences", "user_preferences"],
        });
      }

      return NextResponse.json({
        ok: true,
        bankId: config.bankId,
        hindsightRetained: retainAttempt.ok,
        hindsightOffline: !retainAttempt.ok,
        hindsightWarning: retainAttempt.warning,
        retainRes: retainAttempt.data?.retainRes,
        directiveCreated: retainAttempt.data?.directiveCreated ?? null,
      });
    }

    // 2. Regenerate a single calendar item with Hindsight context (or SQLite fallback if offline)
    if (body.mode === "regenerate_item" && body.item) {
      const item = body.item;
      const instruction = body.instruction?.trim();

      const recallState = await safeRecallWorkflowContext({
        client: hindsight,
        baseUrl: config.baseUrl,
        bankId: config.bankId,
        brandName: brand.name,
        ensureBank: true,
        queries: [
          {
            query: `calendar preferences brand voice ${item.platform} ${item.format} "${item.topic}" target audience performance gaps ${instruction ?? ""}`,
            maxTokens: 2000,
          },
        ],
      });

      const activeDirectives = recallState.activeDirectives
        .map((d) => `- [${d.name}]: ${d.content}`)
        .join("\n");

      const systemPrompt = `You are regenerating a single scheduled content calendar entry for ${brand.name}.
Obey all active Hindsight directives (including calendar & voice preferences) and avoid repeating the existing topic "${item.topic}".

ACTIVE DIRECTIVES:
${activeDirectives || "(None)"}

Return ONLY valid JSON:
{
  "topic": "Fresh, specific topic title",
  "contentIdea": "Concrete 1-2 sentence content concept & hook angle",
  "targetAudience": "Specific target persona",
  "marketingObjective": "Specific measurable marketing objective",
  "format": "${item.format}",
  "pillar": "${item.pillar}",
  "rationale": "Why this regenerated slot fits brand profile & any retrieved memories"
}`;

      const userPrompt = [
        `Scheduled Date: ${item.date}`,
        `Platform: ${item.platform}`,
        `Preferred Format: ${item.format}`,
        `Previous Topic to replace: "${item.topic}"`,
        `Marketing Objective: ${item.marketingObjective}`,
        instruction
          ? `User Regeneration Instruction: "${instruction}"`
          : "Generate a sharper, higher-ROI alternative angle.",
      ].join("\n");

      const generated = await generateWithLlmOrHindsight({
        llmConfig,
        hindsightClient: hindsight,
        bankId: config.bankId,
        systemPrompt,
        userPrompt,
        retrievedPromptContext: recallState.promptString,
        retrievedMemories: recallState.memories,
        hindsightOffline: recallState.hindsightOffline,
        offlineFallback: () => {
          const fb = buildOfflineRegenItemFallback({ brand, item, instruction });
          return {
            text: fb.contentIdea,
            structured: fb as unknown as Record<string, unknown>,
          };
        },
        responseSchema: {
          type: "object",
          properties: {
            topic: { type: "string" },
            contentIdea: { type: "string" },
            targetAudience: { type: "string" },
            marketingObjective: { type: "string" },
            format: { type: "string" },
            pillar: { type: "string" },
            rationale: { type: "string" },
          },
          required: ["topic", "contentIdea", "targetAudience", "marketingObjective"],
        },
      });

      const isOffline = Boolean(recallState.hindsightOffline || generated.hindsightOffline);
      const parsed = generated.structured as Partial<CalendarItem> | null;

      if (instruction && !isOffline) {
        await safeRetainOperation(
          () =>
            hindsight.retain(
              config.bankId,
              `Calendar Entry Regeneration Feedback (${item.platform} ${item.date}): "${instruction}"`,
              {
                context: "User feedback during calendar item regeneration",
                tags: ["calendar_preferences", "user_feedback", item.platform.toLowerCase()],
                timestamp: new Date().toISOString(),
              }
            ),
          config.baseUrl
        );
      }

      const updatedItem: CalendarItem = {
        ...item,
        topic: parsed?.topic || `${item.pillar}: Fresh ${item.platform} benchmark angle`,
        contentIdea:
          parsed?.contentIdea ||
          (typeof generated.text === "string" && generated.text.length < 350
            ? generated.text
            : `Updated ${item.platform} ${item.format} tailored to ${item.targetAudience}.`),
        targetAudience: parsed?.targetAudience || item.targetAudience,
        marketingObjective: parsed?.marketingObjective || item.marketingObjective,
        format: (parsed?.format as ContentFormat) || item.format,
        pillar: parsed?.pillar || item.pillar,
        rationale:
          parsed?.rationale ||
          (isOffline
            ? "Regenerated using SQLite brand profile while Hindsight was offline (0 Hindsight memories recalled)."
            : `Regenerated using ${recallState.memories.length} Hindsight memories.`),
      };

      updateCalendarItemInDb(item.id, updatedItem);
      if (!isOffline) {
        insertRetrievalLogInDb(brand.id, {
          id: `ret-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          sourceModule: "Calendar Entry Regenerator",
          query: item.topic,
          recalledCount: recallState.memories.length,
          memories: recallState.memories,
        });
      }

      return NextResponse.json({
        ok: true,
        bankId: config.bankId,
        hindsightOffline: isOffline,
        hindsightWarning: isOffline
          ? recallState.warning ??
            `Hindsight offline at ${config.baseUrl}. Regenerated from SQLite brand profile only.`
          : undefined,
        item: updatedItem,
        retrievedMemories: isOffline ? [] : recallState.memories,
        usedProvider: generated.usedProvider,
      });
    }

    // 3. Generate Weekly or Monthly AI Content Calendar Plan
    const cadence: CalendarCadence = body.cadence === "monthly" ? "monthly" : "weekly";
    const platforms: Platform[] =
      Array.isArray(body.platforms) && body.platforms.length > 0
        ? body.platforms
        : ["LinkedIn", "X"];
    const formats: ContentFormat[] =
      Array.isArray(body.formats) && body.formats.length > 0
        ? body.formats
        : ["Carousel", "Thread", "Deep Dive", "Short Post"];
    const objective =
      body.marketingObjective?.trim() ||
      "Build engineering pipeline and close underserved content gaps";
    const startDate = body.startDate || new Date().toISOString().slice(0, 10);

    const published = listContentsInDb(brand.id);
    const gaps = computeDynamicGapsFromDb(brand.id);

    const recallState = await safeRecallWorkflowContext({
      client: hindsight,
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      brandName: brand.name,
      ensureBank: true,
      queries: [
        {
          query: `calendar preferences brand voice tone target audience past content performance gaps "${objective}" ${platforms.join(" ")} ${formats.join(" ")}`,
          maxTokens: 2800,
        },
      ],
    });

    const activeDirectives = recallState.activeDirectives
      .map((d) => `- [${d.name}]: ${d.content}`)
      .join("\n");

    const slotCount = cadence === "weekly" ? 4 : 10;
    const horizonDays = cadence === "weekly" ? 7 : 28;

    const coveredSummary = published
      .slice(0, 10)
      .map((p) => `- [${p.platform} ${p.format}] "${p.title}" (${p.engagementRate}% eng)`)
      .join("\n");

    const gapsSummary = gaps
      .map((g) => `- ${g.pillar} (${g.severity}, ${g.daysSinceLastPost}d silent): ${g.suggestedTopic}`)
      .join("\n");

    const systemPrompt = `You are an AI Content Calendar Strategist for ${brand.name} (${brand.industry}).
Generate a ${cadence.toUpperCase()} marketing content plan (${slotCount} scheduled entries spread across ${horizonDays} days starting ${startDate}).
You MUST ground the schedule in:
1. Brand profile & target audience (${brand.audienceSegments.map((s) => s.name).join(", ")})
2. Brand voice & calendar preferences stored in Hindsight (including active directives below)
3. Previously published content (avoid repeating covered topics unless strategically justified)
4. Past performance (favor high-performing formats/angles, avoid low-ROI generic announcements)
5. Content gaps listed below

ACTIVE HINDSIGHT DIRECTIVES & CALENDAR PREFERENCES:
${activeDirectives || "(None yet)"}

PREVIOUSLY PUBLISHED CONTENT (AVOID REPETITION):
${coveredSummary}

CONTENT GAPS TO PRIORITIZE:
${gapsSummary}

CONSTRAINTS:
- Allowed Platforms: ${platforms.join(", ")}
- Allowed Formats: ${formats.join(", ")}
- Primary Marketing Objective: ${objective}
- Date format: YYYY-MM-DD starting at ${startDate} within +0..+${horizonDays - 1} days.

Return ONLY valid JSON:
{
  "planSummary": "2-sentence summary explaining cadence, gap coverage, and Hindsight preferences applied",
  "items": [
    {
      "date": "YYYY-MM-DD",
      "platform": "one of allowed platforms",
      "format": "one of allowed formats",
      "pillar": "brand content pillar",
      "topic": "Concise topic title",
      "contentIdea": "Specific 1-2 sentence content concept & hook",
      "targetAudience": "Specific persona from target audience",
      "marketingObjective": "Specific objective for this post",
      "rationale": "Why this slot was chosen based on Hindsight memories & gaps"
    }
  ]
}`;

    const generated = await generateWithLlmOrHindsight({
      llmConfig,
      hindsightClient: hindsight,
      bankId: config.bankId,
      systemPrompt,
      userPrompt: `Generate ${slotCount} ${cadence} content calendar entries from ${startDate} for platforms [${platforms.join(", ")}] and formats [${formats.join(", ")}] targeting objective: "${objective}".`,
      retrievedPromptContext: recallState.promptString,
      retrievedMemories: recallState.memories,
      hindsightOffline: recallState.hindsightOffline,
      offlineFallback: () => {
        const fb = buildOfflineCalendarFallback({
          brand,
          cadence,
          platforms,
          formats,
          objective,
          startDate,
          gaps,
        });
        return {
          text: fb.planSummary,
          structured: fb as unknown as Record<string, unknown>,
        };
      },
      responseSchema: {
        type: "object",
        properties: {
          planSummary: { type: "string" },
          items: { type: "array" },
        },
        required: ["planSummary", "items"],
      },
    });

    const isOffline = Boolean(recallState.hindsightOffline || generated.hindsightOffline);
    const hindsightWarning = isOffline
      ? recallState.warning ??
        `Hindsight offline at ${config.baseUrl}. Calendar built from SQLite brand profile & content gaps only — zero Hindsight memories used.`
      : undefined;

    const parsed = generated.structured as {
      planSummary?: string;
      items?: Array<Partial<CalendarItem>>;
    } | null;

    const rawItems = parsed?.items && parsed.items.length > 0 ? parsed.items : [];
    const items: CalendarItem[] = rawItems.map((it, idx) => {
      const plat =
        it.platform && platforms.includes(it.platform)
          ? it.platform
          : platforms[idx % platforms.length];
      const fmt =
        it.format && formats.includes(it.format)
          ? it.format
          : formats[idx % formats.length];
      const dayOffset = Math.floor((idx * horizonDays) / Math.max(rawItems.length, 1));
      return {
        id: `cal-ai-${Date.now()}-${idx}`,
        date:
          it.date && /^\d{4}-\d{2}-\d{2}$/.test(it.date)
            ? it.date
            : addDaysIso(startDate, dayOffset),
        platform: plat,
        format: fmt,
        pillar:
          it.pillar ||
          gaps[idx % gaps.length]?.pillar ||
          brand.contentPillars[idx % brand.contentPillars.length],
        topic: it.topic || `${plat} ${fmt} for ${objective}`,
        contentIdea:
          it.contentIdea ||
          `Grounded ${plat} ${fmt} addressing ${brand.audienceSegments[0]?.name ?? "target buyers"}.`,
        targetAudience:
          it.targetAudience ||
          brand.audienceSegments[idx % brand.audienceSegments.length]?.name ||
          "Technical Decision Makers",
        marketingObjective: it.marketingObjective || objective,
        status: "Planned",
        rationale:
          it.rationale ||
          (isOffline
            ? "Built from SQLite content gaps while Hindsight was offline (0 Hindsight memories used)."
            : `Grounded in ${recallState.memories.length} Hindsight memories and content gap priorities.`),
      };
    });

    const planSummary =
      parsed?.planSummary ||
      `Generated ${items.length}-item ${cadence} content calendar across ${platforms.join(", ")}.`;

    if (!isOffline) {
      await safeRetainOperation(
        () =>
          hindsight.retain(
            config.bankId,
            `Generated ${cadence} AI Content Calendar (${items.length} posts starting ${startDate}) for "${objective}" across ${platforms.join(", ")}. Summary: ${planSummary}`,
            {
              context: "AI Content Calendar generation",
              tags: ["calendar", "strategy", ...platforms.map((p) => p.toLowerCase())],
              timestamp: new Date().toISOString(),
            }
          ),
        config.baseUrl
      );
    }

    const persistedItems = replacePlannedCalendarItemsInDb(
      brand.id,
      items,
      Boolean(body.replaceExistingPlanned)
    );
    if (!isOffline) {
      insertRetrievalLogInDb(brand.id, {
        id: `ret-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        sourceModule: "AI Content Calendar",
        query: objective,
        recalledCount: recallState.memories.length,
        memories: recallState.memories,
      });
    }

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      hindsightOffline: isOffline,
      hindsightWarning,
      planSummary,
      items: persistedItems,
      retrievedMemories: isOffline ? [] : recallState.memories,
      usedProvider: generated.usedProvider,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
