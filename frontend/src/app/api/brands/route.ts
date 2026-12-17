import { NextResponse } from "next/server";
import { createBrandInDb, listBrands, recordAuditLogInDb } from "@/lib/db";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  resolveHindsightConfig,
  retainBrandProfileToHindsight,
} from "@/lib/hindsightServer";
import {
  assertSameOrigin,
  checkRateLimit,
  clampString,
  sanitizePublicError,
} from "@/lib/security";
import type { BrandProfile } from "@/types/marketing";

export async function GET() {
  const brands = listBrands();
  return NextResponse.json({ ok: true, brands });
}

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "brand_mutate", 30, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as Partial<BrandProfile>;
    if (!body.name?.trim() || !body.industry?.trim() || !body.mission?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Brand name, industry, and mission are required." },
        { status: 400 }
      );
    }

    const created = createBrandInDb({
      name: clampString(body.name, 120),
      tagline:
        clampString(body.tagline, 240) ||
        `${clampString(body.name, 80)} — AI-Powered Content Strategy`,
      industry: clampString(body.industry, 120),
      website: clampString(body.website, 240) || "https://example.com",
      mission: clampString(body.mission, 1200),
      hindsightBankId: body.hindsightBankId,
      contentPillars:
        Array.isArray(body.contentPillars) && body.contentPillars.length > 0
          ? body.contentPillars
          : ["Product Value", "Customer Stories", "Thought Leadership"],
      audienceSegments:
        Array.isArray(body.audienceSegments) && body.audienceSegments.length > 0
          ? body.audienceSegments
          : [
              {
                id: `seg-${Date.now()}`,
                name: "Primary Decision Makers",
                role: "Buyer & Champion",
                painPoints: ["Slow manual workflows", "Lack of measurable ROI"],
                preferredFormats: ["Carousel", "Case Study"],
              },
            ],
      tone: body.tone ?? {
        technicalVsAccessible: 65,
        boldVsMeasured: 60,
        storyVsData: 75,
        conciseVsDetailed: 70,
      },
      preferredTerms: body.preferredTerms ?? [],
      bannedWords: body.bannedWords ?? ["synergy", "game-changer"],
      learnedVoiceRules: body.learnedVoiceRules ?? [],
    });

    let hindsightSynced = false;
    let hindsightError: string | undefined;

    try {
      const config = resolveHindsightConfig(req, created.hindsightBankId);
      const client = createHindsightClient(config);
      await ensureMarketingBank(client, created.hindsightBankId, created.name);
      await retainBrandProfileToHindsight(client, created.hindsightBankId, created);
      hindsightSynced = true;
    } catch (err) {
      hindsightError = formatHindsightError(err).message;
    }

    recordAuditLogInDb({
      category: "brand",
      action: "create_brand",
      status: hindsightSynced ? "success" : "info",
      detail: `Created brand "${created.name}" (${created.hindsightBankId}); Hindsight synced: ${hindsightSynced}`,
    });

    return NextResponse.json(
      {
        ok: true,
        brand: created,
        hindsightSynced,
        hindsightError,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicError(err, "Failed to create brand."),
      },
      { status: 500 }
    );
  }
}
