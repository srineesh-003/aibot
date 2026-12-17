import { NextResponse } from "next/server";
import { deleteCalendarItemInDb, updateCalendarItemInDb } from "@/lib/db";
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

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const raw = (await req.json()) as Record<string, unknown>;
    const patch: Partial<CalendarItem> = {};

    if (typeof raw.date === "string") {
      if (!isValidIsoDate(raw.date)) {
        return NextResponse.json(
          { ok: false, error: "Date must be YYYY-MM-DD." },
          { status: 400 }
        );
      }
      patch.date = raw.date;
    }
    if (typeof raw.platform === "string") {
      if (!isValidPlatform(raw.platform)) {
        return NextResponse.json({ ok: false, error: "Invalid platform." }, { status: 400 });
      }
      patch.platform = raw.platform as CalendarItem["platform"];
    }
    if (typeof raw.format === "string") {
      if (!isValidFormat(raw.format)) {
        return NextResponse.json({ ok: false, error: "Invalid format." }, { status: 400 });
      }
      patch.format = raw.format as CalendarItem["format"];
    }
    if (typeof raw.status === "string") {
      if (!isValidCalendarStatus(raw.status)) {
        return NextResponse.json({ ok: false, error: "Invalid status." }, { status: 400 });
      }
      patch.status = raw.status as CalendarItem["status"];
    }
    if (typeof raw.topic === "string") {
      const topic = clampString(raw.topic, 220);
      if (!topic) {
        return NextResponse.json({ ok: false, error: "Topic cannot be empty." }, { status: 400 });
      }
      patch.topic = topic;
    }
    if (typeof raw.pillar === "string") patch.pillar = clampString(raw.pillar, 120);
    if (typeof raw.contentIdea === "string") patch.contentIdea = clampString(raw.contentIdea, 1200);
    if (typeof raw.targetAudience === "string")
      patch.targetAudience = clampString(raw.targetAudience, 160);
    if (typeof raw.marketingObjective === "string")
      patch.marketingObjective = clampString(raw.marketingObjective, 220);
    if (typeof raw.draftContent === "string")
      patch.draftContent = clampString(raw.draftContent, 8000);
    if (typeof raw.notes === "string") patch.notes = clampString(raw.notes, 1000);
    if (typeof raw.rationale === "string") patch.rationale = clampString(raw.rationale, 600);

    const updated = updateCalendarItemInDb(id, patch);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "Calendar entry not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizePublicError(err, "Failed to update calendar entry.") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const deleted = deleteCalendarItemInDb(id);
  if (!deleted) {
    return NextResponse.json(
      { ok: false, error: "Calendar entry not found." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true, id });
}
