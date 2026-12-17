import { NextResponse } from "next/server";
import { getBrandById, recordAuditLogInDb, updateBrandInDb } from "@/lib/db";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  resolveHindsightConfig,
  retainBrandProfileToHindsight,
} from "@/lib/hindsightServer";
import { assertSameOrigin, checkRateLimit, sanitizePublicError } from "@/lib/security";
import type { BrandProfile } from "@/types/marketing";

export async function GET(
  _req: Request,
  context: { params: Promise<{ brandId: string }> }
) {
  const { brandId } = await context.params;
  const brand = getBrandById(brandId);
  return NextResponse.json({ ok: true, brand });
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ brandId: string }> }
) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "brand_mutate", 40, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const { brandId } = await context.params;
    const body = (await req.json()) as BrandProfile;

    if (!body.name?.trim() || !body.industry?.trim() || !body.mission?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Brand name, industry, and mission are required." },
        { status: 400 }
      );
    }

    const updated = updateBrandInDb(brandId, body);

    let hindsightSynced = false;
    let hindsightError: string | undefined;

    try {
      const config = resolveHindsightConfig(req, updated.hindsightBankId);
      const client = createHindsightClient(config);
      await ensureMarketingBank(client, updated.hindsightBankId, updated.name);
      await retainBrandProfileToHindsight(client, updated.hindsightBankId, updated);
      hindsightSynced = true;
    } catch (err) {
      hindsightError = formatHindsightError(err).message;
    }

    recordAuditLogInDb({
      category: "brand",
      action: "update_brand",
      status: hindsightSynced ? "success" : "info",
      detail: `Updated brand profile "${updated.name}" (${updated.hindsightBankId}); Hindsight synced: ${hindsightSynced}`,
    });

    return NextResponse.json({
      ok: true,
      brand: updated,
      hindsightSynced,
      hindsightError,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicError(err, "Failed to update brand."),
      },
      { status: 500 }
    );
  }
}
