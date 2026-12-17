import { NextResponse } from "next/server";
import {
  appendLearnedVoiceRuleInDb,
  enqueuePendingHindsightSyncInDb,
  getBrandById,
  insertFeedbackEventInDb,
  recordAuditLogInDb,
  updateChatMessageFeedbackInDb,
  updateSocialGenerationFeedbackInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  resolveHindsightConfig,
  safeRetainOperation,
} from "@/lib/hindsightServer";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";

type FeedbackAction =
  | "approved"
  | "edited"
  | "rejected"
  | "excellent"
  | "good"
  | "needs_improvement";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "agent_feedback", 40, 60_000);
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
      source?: "chat" | "social";
      messageId?: string;
      generationId?: string;
      action: FeedbackAction;
      platform: string;
      pillar?: string;
      topic: string;
      targetAudience?: string;
      originalDraft: string;
      editedDraft?: string;
      note?: string;
      editDistancePct?: number;
    };

    const brand = getBrandById(body.brandId);
    // Strict brand isolation: bind feedback retention strictly to brand's bank
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    const client = createHindsightClient(config);

    const isPositive =
      body.action === "approved" ||
      body.action === "excellent" ||
      body.action === "good";
    const isNegative =
      body.action === "rejected" || body.action === "needs_improvement";

    const feedbackLines = [
      `User Feedback on Generated ${body.platform} Content (${body.action.toUpperCase()}):`,
      `Topic: "${body.topic}"${body.pillar ? ` (${body.pillar})` : ""}`,
      body.targetAudience ? `Target Audience: ${body.targetAudience}` : "",
      body.editDistancePct !== undefined
        ? `Edit Distance: ${body.editDistancePct}%`
        : "",
      body.note?.trim()
        ? `Explicit User Critique / Preference: "${body.note.trim()}"`
        : "",
      body.action === "excellent"
        ? `Successful Messaging Pattern (REPLICATE): Rated EXCELLENT. Keep this hook style, structure, and voice for ${body.platform} (${body.targetAudience ?? "target audience"}):\n${body.originalDraft.slice(0, 500)}`
        : "",
      body.action === "good"
        ? `Positive Signal: Rated GOOD for ${body.platform}. Messaging resonated well with brand voice.`
        : "",
      body.action === "needs_improvement"
        ? `Needs Improvement (ADAPT FUTURE GENERATIONS): User flagged this ${body.platform} post as needing improvement.${body.note?.trim() ? ` Required change: ${body.note.trim()}` : ""}`
        : "",
      body.action === "edited" && body.editedDraft
        ? `User's Preferred Final Copy:\n${body.editedDraft}`
        : "",
      body.action === "rejected"
        ? `Strategy / Angle Did Not Work: User rejected this framing on "${body.topic}".`
        : "",
      body.action === "approved"
        ? `Strategy Worked: User approved draft as-is with zero edits.`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const tags = [
      "user_feedback",
      "brand_voice",
      "user_preferences",
      body.platform.toLowerCase(),
      isPositive
        ? "strategy_worked"
        : isNegative
        ? "strategy_did_not_work"
        : "voice_correction",
      body.action === "excellent" ? "successful_pattern" : body.action,
    ];

    let directiveCreated: string | null = null;
    const ruleText = body.note?.trim();

    const retainAttempt = await safeRetainOperation(async () => {
      await ensureMarketingBank(client, config.bankId, brand.name);
      const retainRes = await client.retain(config.bankId, feedbackLines, {
        documentId: `feedback_${Date.now()}`,
        context: `User ${body.action} feedback on ${body.platform} content`,
        tags,
        metadata: {
          action: body.action,
          platform: body.platform,
          pillar: body.pillar ?? "social",
          edit_distance_pct: String(body.editDistancePct ?? 0),
        },
        timestamp: new Date().toISOString(),
      });

      if (
        ruleText &&
        (body.action === "edited" ||
          body.action === "rejected" ||
          body.action === "needs_improvement" ||
          body.action === "excellent")
      ) {
        const directive = await client.createDirective(
          config.bankId,
          `Feedback (${body.platform} ${body.action} ${new Date().toISOString().slice(0, 10)})`,
          body.action === "excellent"
            ? `Preferred pattern for ${body.platform}: ${ruleText}`
            : ruleText,
          {
            priority:
              body.action === "needs_improvement" || body.action === "rejected" ? 95 : 85,
            isActive: true,
            tags: ["user_feedback", "brand_voice", "user_preferences"],
          }
        );
        directiveCreated = directive.name;
      }

      return retainRes;
    }, config.baseUrl);

    if (!retainAttempt.ok) {
      enqueuePendingHindsightSyncInDb(brand.id, "retain", {
        documentId: `feedback_${Date.now()}`,
        content: feedbackLines,
        context: `User ${body.action} feedback on ${body.platform} content`,
        tags,
      });
      if (
        ruleText &&
        (body.action === "edited" ||
          body.action === "rejected" ||
          body.action === "needs_improvement" ||
          body.action === "excellent")
      ) {
        enqueuePendingHindsightSyncInDb(brand.id, "directive", {
          name: `Feedback (${body.platform} ${body.action} ${new Date().toISOString().slice(0, 10)})`,
          content:
            body.action === "excellent"
              ? `Preferred pattern for ${body.platform}: ${ruleText}`
              : ruleText,
          priority:
            body.action === "needs_improvement" || body.action === "rejected" ? 95 : 85,
          tags: ["user_feedback", "brand_voice", "user_preferences"],
        });
      }
    }

    // Persist feedback & learned rules in SQLite
    insertFeedbackEventInDb(brand.id, {
      source: body.source ?? "chat",
      action: body.action,
      editDistancePct: body.editDistancePct ?? 0,
      note: ruleText,
    });

    const learnedRule =
      ruleText ||
      (body.action === "approved" || body.action === "excellent" || body.action === "good"
        ? `Validated ${body.platform} messaging pattern (${body.action}).`
        : `Adjusted ${body.platform} copy (${body.editDistancePct ?? 65}% diff).`);

    if (ruleText || body.action === "edited" || body.action === "rejected" || body.action === "needs_improvement") {
      appendLearnedVoiceRuleInDb(
        brand.id,
        learnedRule,
        `${body.source === "social" ? "Social Studio" : "AI Chat"} (${body.action})`,
        isPositive ? 0.96 : 0.93
      );
    }

    if (body.messageId && (body.action === "approved" || body.action === "edited" || body.action === "rejected")) {
      updateChatMessageFeedbackInDb(
        body.messageId,
        {
          action: body.action,
          note: ruleText || undefined,
          editDistancePct: body.editDistancePct ?? 0,
          learnedRule,
          directiveCreated,
          hindsightRetained: retainAttempt.ok,
        },
        body.action === "edited" ? body.editedDraft : undefined
      );
    }

    if (
      body.generationId &&
      (body.action === "excellent" || body.action === "good" || body.action === "needs_improvement")
    ) {
      updateSocialGenerationFeedbackInDb(body.generationId, {
        rating: body.action,
        note: ruleText || undefined,
        directiveCreated,
        hindsightRetained: retainAttempt.ok,
        retainedAt: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    }

    recordAuditLogInDb({
      category: "hindsight",
      action: `feedback_${body.action}`,
      status: retainAttempt.ok ? "success" : "info",
      detail: `${body.platform} ${body.action} feedback for ${brand.name} (${config.bankId}); Hindsight retained: ${retainAttempt.ok}`,
    });

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      hindsightRetained: retainAttempt.ok,
      hindsightOffline: !retainAttempt.ok,
      hindsightWarning: retainAttempt.warning,
      retainRes: retainAttempt.data,
      directiveCreated,
      learnedRule,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message },
      { status: formatted.statusCode }
    );
  }
}
