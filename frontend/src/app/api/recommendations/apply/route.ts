import { NextResponse } from "next/server";
import { applyRecommendationInDb, getBrandById } from "@/lib/db";
import { assertSameOrigin, checkRateLimit, sanitizePublicError } from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "rec_apply", 40, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as { brandId?: string; recId: string };
    if (!body.recId) {
      return NextResponse.json(
        { ok: false, error: "recId is required." },
        { status: 400 }
      );
    }
    const brand = getBrandById(body.brandId);
    const res = applyRecommendationInDb(brand.id, body.recId);
    if (!res) {
      return NextResponse.json(
        { ok: false, error: "Recommendation not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicError(err, "Failed to apply recommendation."),
      },
      { status: 500 }
    );
  }
}
