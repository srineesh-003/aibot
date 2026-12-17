import { NextResponse } from "next/server";
import {
  deleteLinkedInDraftInDb,
  getBrandById,
  getLinkedInDraftInDb,
  listContentsInDb,
  listLinkedInDraftsInDb,
  recordAuditLogInDb,
  saveLinkedInDraftInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  resolveHindsightConfig,
  safeRecallWorkflowContext,
} from "@/lib/hindsightServer";
import { generateWithLlmOrHindsight, resolveLlmConfig } from "@/lib/llmProvider";
import {
  assertSameOrigin,
  checkRateLimit,
  clampString,
  sanitizePublicError,
} from "@/lib/security";
import type {
  LinkedInDraftItem,
  LinkedInDraftType,
} from "@/types/marketing";

const VALID_TYPES = new Set<LinkedInDraftType>(["post", "carousel", "article"]);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const brand = getBrandById(url.searchParams.get("brandId") || undefined);
  const drafts = listLinkedInDraftsInDb(brand.id);
  return NextResponse.json({ ok: true, brandId: brand.id, drafts });
}

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "linkedin_draft_gen", 25, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      brandId?: string;
      postType?: LinkedInDraftType;
      topic?: string;
      pillar?: string;
      objective?: string;
      visibility?: "PUBLIC" | "CONNECTIONS";
    };

    const topic = clampString(body.topic, 300);
    if (!topic) {
      return NextResponse.json(
        { ok: false, error: "Topic / brief is required to generate a LinkedIn draft." },
        { status: 400 }
      );
    }

    const postType: LinkedInDraftType =
      body.postType && VALID_TYPES.has(body.postType) ? body.postType : "post";
    const visibility = body.visibility === "CONNECTIONS" ? "CONNECTIONS" : "PUBLIC";

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const pillar =
      clampString(body.pillar, 120) || brand.contentPillars[0] || "Core Strategy";
    const objective =
      clampString(body.objective, 200) ||
      "Educate technical B2B decision makers without hype";

    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    const hindsight = createHindsightClient(config);
    const llmConfig = resolveLlmConfig();

    const recallState = await safeRecallWorkflowContext({
      client: hindsight,
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      brandName: brand.name,
      ensureBank: false,
      queries: [
        {
          query: `LinkedIn ${postType} "${topic}" ${pillar} brand voice preferences feedback rules ${brand.name}`,
          maxTokens: 2000,
        },
      ],
    });

    const systemPrompt = `You are creating an executive LinkedIn ${postType} draft for ${brand.name} (${brand.industry}).
Brand positioning: "${brand.tagline}".
Mission: ${brand.mission}
Content Pillar: ${pillar}
Tone calibration: Technical ${brand.tone.technicalVsAccessible}/100, Concise ${brand.tone.conciseVsDetailed}/100, Data-Driven ${brand.tone.storyVsData}/100.
Preferred terms: ${brand.preferredTerms.join(", ")}.
BANNED WORDS (NEVER USE): ${brand.bannedWords.join(", ")}.
Active Hindsight directives:
${recallState.activeDirectives.map((d) => `- [${d.name}]: ${d.content}`).join("\n") || "(None)"}

Return ONLY valid JSON:
{
  "title": "Sharp headline or slide-deck title",
  "content": "Complete ready-to-review LinkedIn ${postType} body copy (structured for LinkedIn reading)",
  "carouselSlides": ${postType === "carousel" ? '["Slide 1 hook", "Slide 2 architecture/data", "Slide 3 benchmark", "Slide 4 CTA"]' : "[]"},
  "hashtags": ["3-5 relevant technical hashtags without spam"]
}`;

    const userPrompt = `Draft a LinkedIn ${postType} on topic: "${topic}" for pillar "${pillar}". Objective: ${objective}. Target audience: ${brand.audienceSegments[0]?.name || "Engineering Leaders"}.`;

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
        const slides =
          postType === "carousel"
            ? [
                `${topic}: Production Reality Check`,
                `Why ${brand.audienceSegments[0]?.name || "engineering teams"} hit limits on generic workflows`,
                `How ${brand.name} instruments ${brand.preferredTerms.slice(0, 2).join(" & ") || pillar} cleanly`,
                `Implementation takeaway & discussion prompt`,
              ]
            : [];
        const bodyText =
          postType === "article"
            ? `Introduction\nWhy ${pillar} matters now for ${brand.audienceSegments[0]?.name || "engineering leaders"}.\n\nKey Architecture Lessons\n${brand.mission}\n\nPractical Checklist\n1. Measure latency and regression rates against concrete baselines (${brand.preferredTerms.slice(0, 3).join(", ")}).\n2. Avoid unverified claims (${brand.bannedWords.slice(0, 2).join(", ") || "hype phrases"}).\n3. Iterate from production telemetry (${contents.length} local benchmark pieces tracked).\n\nConclusion\nWhat telemetry bottleneck is slowing down your ${pillar.toLowerCase()} rollout?`
            : postType === "carousel"
            ? `Swipe-by-slide brief on ${topic} (${pillar}) for ${brand.audienceSegments[0]?.name || "technical leaders"}. Review slides below before manual approval.`
            : `${topic} — lessons from ${brand.name} (${pillar}):\n\nMost teams start with guesswork instead of production telemetry.\n\nWhat changed our benchmark results:\n• Concrete instrumentation across ${brand.preferredTerms.slice(0, 3).join(", ") || pillar}\n• Explicit guardrails for ${brand.audienceSegments[0]?.role || "platform engineers"}\n• Measuring real output instead of vanity metrics\n\nHow is your engineering team handling this today?`;
        return {
          text: bodyText,
          structured: {
            title: `${pillar}: ${topic}`,
            content: bodyText,
            carouselSlides: slides,
            hashtags: brand.preferredTerms
              .slice(0, 4)
              .map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, "")}`)
              .filter((t) => t.length > 1),
          },
        };
      },
      responseSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          content: { type: "string" },
          carouselSlides: { type: "array", items: { type: "string" } },
          hashtags: { type: "array", items: { type: "string" } },
        },
        required: ["title", "content"],
      },
    });

    const parsed = generated.structured as {
      title?: string;
      content?: string;
      carouselSlides?: string[];
      hashtags?: string[];
    } | null;

    const now = new Date().toISOString();
    const draft: LinkedInDraftItem = {
      id: `lid-${Date.now()}`,
      brandId: brand.id,
      postType,
      title: clampString(parsed?.title, 200) || `${pillar}: ${topic}`,
      content: clampString(parsed?.content || generated.text, 2900),
      carouselSlides: Array.isArray(parsed?.carouselSlides)
        ? parsed!.carouselSlides.slice(0, 10).map((s) => String(s).slice(0, 300))
        : [],
      hashtags: Array.isArray(parsed?.hashtags)
        ? parsed!.hashtags.slice(0, 6).map((t) => String(t).slice(0, 40))
        : [],
      visibility,
      status: "draft",
      approvedAt: null,
      publishedPostId: null,
      publishedPostUrl: null,
      lastError: null,
      hindsightOffline: Boolean(recallState.hindsightOffline || generated.hindsightOffline),
      hindsightWarning: recallState.warning ?? undefined,
      createdAt: now,
      updatedAt: now,
    };

    saveLinkedInDraftInDb(draft);
    recordAuditLogInDb({
      category: "linkedin",
      action: "generate_draft",
      status: "success",
      detail: `Generated draft-only LinkedIn ${postType} "${draft.title}" (manual approval required before publish).`,
    });

    return NextResponse.json({ ok: true, draft }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizePublicError(err, "Failed to generate LinkedIn draft.") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "linkedin_draft_mutate", 40, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      id?: string;
      action?: "approve" | "edit";
      title?: string;
      content?: string;
      carouselSlides?: string[];
      hashtags?: string[];
      visibility?: "PUBLIC" | "CONNECTIONS";
    };

    if (!body.id) {
      return NextResponse.json({ ok: false, error: "Draft id is required." }, { status: 400 });
    }
    const existing = getLinkedInDraftInDb(body.id);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "LinkedIn draft not found." }, { status: 404 });
    }
    if (existing.status === "published") {
      return NextResponse.json(
        { ok: false, error: "Published LinkedIn posts cannot be edited." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const nextTitle =
      typeof body.title === "string" && body.title.trim()
        ? clampString(body.title, 200)
        : existing.title;
    const nextContent =
      typeof body.content === "string" && body.content.trim()
        ? clampString(body.content, 2900)
        : existing.content;
    const nextSlides = Array.isArray(body.carouselSlides)
      ? body.carouselSlides.map((s) => clampString(s, 300)).filter(Boolean)
      : existing.carouselSlides;
    const nextHashtags = Array.isArray(body.hashtags)
      ? body.hashtags.map((h) => clampString(h, 40)).filter(Boolean)
      : existing.hashtags;
    const nextVisibility =
      body.visibility === "CONNECTIONS"
        ? "CONNECTIONS"
        : body.visibility === "PUBLIC"
        ? "PUBLIC"
        : existing.visibility;

    // Any edit reverts manual approval so modified content must be re-approved
    const isApprove = body.action === "approve";
    const updated: LinkedInDraftItem = {
      ...existing,
      title: nextTitle,
      content: nextContent,
      carouselSlides: nextSlides,
      hashtags: nextHashtags,
      visibility: nextVisibility,
      status: isApprove ? "approved" : "draft",
      approvedAt: isApprove ? now : null,
      lastError: null,
      updatedAt: now,
    };

    saveLinkedInDraftInDb(updated);
    recordAuditLogInDb({
      category: "linkedin",
      action: isApprove ? "approve_draft" : "edit_draft",
      status: "success",
      detail: `${isApprove ? "Manually approved" : "Edited"} LinkedIn ${updated.postType} draft "${updated.title}"`,
    });

    return NextResponse.json({ ok: true, draft: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizePublicError(err, "Failed to update LinkedIn draft.") },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const url = new URL(req.url);
  const id = url.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Draft id is required." }, { status: 400 });
  }
  const deleted = deleteLinkedInDraftInDb(id);
  if (!deleted) {
    return NextResponse.json({ ok: false, error: "Draft not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
