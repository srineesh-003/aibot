import { NextResponse } from "next/server";
import {
  getBrandById,
  listContentsInDb,
  markContentIngestedInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  resolveHindsightConfig,
  retainBrandProfileToHindsight,
  retainPublishedContentToHindsight,
} from "@/lib/hindsightServer";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "hindsight_bootstrap", 10, 60_000);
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
    };

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    if (config.configError) {
      return NextResponse.json({ ok: false, error: config.configError }, { status: 503 });
    }
    const client = createHindsightClient(config);

    await ensureMarketingBank(client, config.bankId, brand.name);
    await retainBrandProfileToHindsight(client, config.bankId, brand);

    for (const post of contents) {
      await retainPublishedContentToHindsight(client, config.bankId, post);
      markContentIngestedInDb(post.id);
    }

    const listRes = await client.listMemories(config.bankId, { limit: 100 });

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      totalMemories: listRes.total ?? listRes.items.length,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
