import { NextResponse } from "next/server";
import {
  getBrandById,
  hasDuplicateCalendarItemInDb,
  insertCalendarItemInDb,
  listCalendarInDb,
} from "@/lib/db";
import {
  assertSameOrigin,
  checkRateLimit,
  clampString,
  isValidCalendarStatus,
  isValidFormat,
  isValidIsoDate,
  isValidPlatform,
  sanitizePublicError,
} from "@/lib/security";
import type { CalendarItem } from "@/types/marketing";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const brand = getBrandById(url.searchParams.get("brandId") || undefined);
  const items = listCalendarInDb(brand.id);
  return NextResponse.json({ ok: true, brandId: brand.id, items });
}

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "calendar_mutate", 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      brandId?: string;
      item: Omit<CalendarItem, "id">;
    };

    const topic = clampString(body.item?.topic, 220);
    const date = clampString(body.item?.date, 20);
    if (!topic || !date) {
      return NextResponse.json(
        { ok: false, error: "Calendar entry topic and date are required." },
        { status: 400 }
      );
    }
    if (!isValidIsoDate(date)) {
      return NextResponse.json(
        { ok: false, error: "Date must be a valid YYYY-MM-DD calendar date." },
        { status: 400 }
      );
    }

    const platform = body.item.platform;
    if (!platform || !isValidPlatform(platform)) {
      return NextResponse.json({ ok: false, error: "Invalid platform." }, { status: 400 });
    }
    const format = body.item.format || "Short Post";
    if (!isValidFormat(format)) {
      return NextResponse.json({ ok: false, error: "Invalid format." }, { status: 400 });
    }
    const status = body.item.status || "Planned";
    if (!isValidCalendarStatus(status)) {
      return NextResponse.json({ ok: false, error: "Invalid status." }, { status: 400 });
    }

    const brand = getBrandById(body.brandId);

    if (hasDuplicateCalendarItemInDb(brand.id, date, platform, topic)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Duplicate entry prevented: "${topic}" is already scheduled on ${platform} for ${date}.`,
        },
        { status: 409 }
      );
    }

    const created = insertCalendarItemInDb(brand.id, {
      ...body.item,
      date,
      platform,
      format,
      pillar: clampString(body.item.pillar, 120) || brand.contentPillars[0] || "Core Strategy",
      topic,
      contentIdea: clampString(body.item.contentIdea, 1200) || topic,
      targetAudience:
        clampString(body.item.targetAudience, 160) ||
        brand.audienceSegments[0]?.name ||
        "Target Audience",
      marketingObjective:
        clampString(body.item.marketingObjective, 220) || "Engage target buyers",
      status,
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizePublicError(err, "Failed to save calendar entry.") },
      { status: 500 }
    );
  }
}
