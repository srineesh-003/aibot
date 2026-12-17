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

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      brandId?: string;
      bankId?: string;
    };

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const config = resolveHindsightConfig(req, body.bankId || brand.hindsightBankId);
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
