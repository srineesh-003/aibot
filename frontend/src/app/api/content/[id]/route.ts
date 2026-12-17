import { NextResponse } from "next/server";
import {
  deleteContentInDb,
  recordAuditLogInDb,
  updateContentInDb,
} from "@/lib/db";
import {
  assertSameOrigin,
  checkRateLimit,
  clampString,
  isValidFormat,
  isValidIsoDate,
  isValidPlatform,
  sanitizePublicError,
} from "@/lib/security";
import type { ContentFormat, Platform } from "@/types/marketing";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "content_mutate", 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;

    const patch: Record<string, unknown> = {};
    if (typeof body.title === "string") {
      if (!body.title.trim()) {
        return NextResponse.json({ ok: false, error: "Title cannot be empty." }, { status: 400 });
      }
      patch.title = clampString(body.title, 200);
    }
    if (typeof body.body === "string") {
      if (!body.body.trim()) {
        return NextResponse.json({ ok: false, error: "Body cannot be empty." }, { status: 400 });
      }
      patch.body = clampString(body.body, 8000);
    }
    if (typeof body.platform === "string") {
      if (!isValidPlatform(body.platform)) {
        return NextResponse.json({ ok: false, error: "Invalid platform." }, { status: 400 });
      }
      patch.platform = body.platform as Platform;
    }
    if (typeof body.format === "string") {
      if (!isValidFormat(body.format)) {
        return NextResponse.json({ ok: false, error: "Invalid content format." }, { status: 400 });
      }
      patch.format = body.format as ContentFormat;
    }
    if (typeof body.pillar === "string" && body.pillar.trim()) {
      patch.pillar = clampString(body.pillar, 120);
    }
    if (typeof body.publishedAt === "string") {
      if (!isValidIsoDate(body.publishedAt)) {
        return NextResponse.json(
          { ok: false, error: "publishedAt must be YYYY-MM-DD." },
          { status: 400 }
        );
      }
      patch.publishedAt = body.publishedAt;
    }
    if (typeof body.keyTakeaway === "string") {
      patch.keyTakeaway = clampString(body.keyTakeaway, 500);
    }
    for (const metric of ["impressions", "likes", "comments", "shares", "clicks"] as const) {
      if (body[metric] !== undefined) {
        const val = Number(body[metric]);
        if (!Number.isFinite(val) || val < 0) {
          return NextResponse.json(
            { ok: false, error: `${metric} must be a non-negative number.` },
            { status: 400 }
          );
        }
        patch[metric] = Math.round(val);
      }
    }

    const updated = updateContentInDb(id, patch);
    if (!updated) {
      return NextResponse.json({ ok: false, error: "Content record not found." }, { status: 404 });
    }

    recordAuditLogInDb({
      category: "content",
      action: "update_content",
      status: "success",
      detail: `Updated content item "${updated.title}" (${id})`,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizePublicError(err, "Failed to update content item.") },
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
  const rate = checkRateLimit(req, "content_mutate", 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const { id } = await context.params;
  const deleted = deleteContentInDb(id);
  if (!deleted) {
    return NextResponse.json({ ok: false, error: "Content record not found." }, { status: 404 });
  }

  recordAuditLogInDb({
    category: "content",
    action: "delete_content",
    status: "success",
    detail: `Deleted content item ${id}`,
  });

  return NextResponse.json({ ok: true, id });
}
