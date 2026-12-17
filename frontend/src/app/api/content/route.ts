import { NextResponse } from "next/server";
import {
  getBrandById,
  insertContentsInDb,
  listContentsInDb,
  markContentIngestedInDb,
  recordAuditLogInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  resolveHindsightConfig,
  retainPublishedContentToHindsight,
} from "@/lib/hindsightServer";
import {
  assertSameOrigin,
  checkRateLimit,
  isValidFormat,
  isValidPlatform,
  sanitizePublicError,
} from "@/lib/security";
import type { PublishedContent } from "@/types/marketing";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const brand = getBrandById(url.searchParams.get("brandId") || undefined);
  const items = listContentsInDb(brand.id);
  return NextResponse.json({ ok: true, brandId: brand.id, items });
}

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "content_mutate", 40, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      brandId?: string;
      items?: Array<
        Omit<
          PublishedContent,
          "id" | "engagementRate" | "performanceTier" | "ingestedToMemory"
        >
      >;
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { ok: false, error: "At least one content item is required." },
        { status: 400 }
      );
    }
    if (body.items.length > 200) {
      return NextResponse.json(
        { ok: false, error: "Upload batch exceeds 200-item limit." },
        { status: 400 }
      );
    }

    for (const item of body.items) {
      if (!item.title?.trim() || !item.body?.trim()) {
        return NextResponse.json(
          { ok: false, error: "Every content item requires a title and body." },
          { status: 400 }
        );
      }
      if (!isValidPlatform(item.platform) || !isValidFormat(item.format)) {
        return NextResponse.json(
          { ok: false, error: "Invalid platform or content format." },
          { status: 400 }
        );
      }
      if (
        item.impressions < 0 ||
        item.likes < 0 ||
        item.comments < 0 ||
        item.shares < 0 ||
        item.clicks < 0
      ) {
        return NextResponse.json(
          { ok: false, error: "Metric counts cannot be negative." },
          { status: 400 }
        );
      }
    }

    const brand = getBrandById(body.brandId);
    const created = insertContentsInDb(brand.id, body.items, false);

    let hindsightSyncedCount = 0;
    let hindsightError: string | undefined;

    try {
      const config = resolveHindsightConfig(req, brand.hindsightBankId);
      const client = createHindsightClient(config);
      await ensureMarketingBank(client, brand.hindsightBankId, brand.name);
      for (const post of created) {
        await retainPublishedContentToHindsight(client, brand.hindsightBankId, post);
        markContentIngestedInDb(post.id);
        post.ingestedToMemory = true;
        hindsightSyncedCount += 1;
      }
    } catch (err) {
      hindsightError = formatHindsightError(err).message;
    }

    recordAuditLogInDb({
      category: "content",
      action: "create_content",
      status: "success",
      detail: `Saved ${created.length} content item(s) for brand ${brand.name}; synced ${hindsightSyncedCount} to Hindsight`,
    });

    return NextResponse.json(
      {
        ok: true,
        brandId: brand.id,
        items: created,
        hindsightSyncedCount,
        hindsightError,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicError(err, "Failed to save content."),
      },
      { status: 500 }
    );
  }
}
