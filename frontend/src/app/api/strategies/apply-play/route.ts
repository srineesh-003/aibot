import { NextResponse } from "next/server";
import {
  getBrandById,
  insertCalendarItemInDb,
  markStrategyPlayAddedInDb,
} from "@/lib/db";
import {
  assertSameOrigin,
  checkRateLimit,
  isValidIsoDate,
  sanitizePublicError,
} from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "strategy_apply_play", 40, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      brandId?: string;
      strategyId: string;
      playId: string;
      date?: string;
    };

    if (!body.strategyId || !body.playId) {
      return NextResponse.json(
        { ok: false, error: "strategyId and playId are required." },
        { status: 400 }
      );
    }
    if (body.date && !isValidIsoDate(body.date)) {
      return NextResponse.json(
        { ok: false, error: "date must be YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const brand = getBrandById(body.brandId);
    const updatedStrategy = markStrategyPlayAddedInDb(body.strategyId, body.playId);
    if (!updatedStrategy) {
      return NextResponse.json(
        { ok: false, error: "Strategy not found." },
        { status: 404 }
      );
    }

    const play = updatedStrategy.plays.find((p) => p.id === body.playId);
    if (!play) {
      return NextResponse.json(
        { ok: false, error: "Strategy play not found." },
        { status: 404 }
      );
    }

    const d = new Date();
    d.setDate(d.getDate() + play.week * 5);
    const scheduledDate = body.date || d.toISOString().slice(0, 10);

    const calendarItem = insertCalendarItemInDb(brand.id, {
      date: scheduledDate,
      platform: play.platform,
      pillar: play.pillar,
      topic: play.topic,
      contentIdea: play.contentIdea || play.hookIdea,
      targetAudience:
        play.targetAudience || brand.audienceSegments[0]?.name || "Target Audience",
      marketingObjective: play.marketingObjective || "Execute strategy play",
      format: play.format,
      status: "Planned",
      rationale: play.reasonForRecommendation || play.rationale,
      notes: `Hook: ${play.hookIdea}`,
    });

    return NextResponse.json({
      ok: true,
      strategy: updatedStrategy,
      calendarItem,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicError(err, "Failed to schedule play."),
      },
      { status: 500 }
    );
  }
}
