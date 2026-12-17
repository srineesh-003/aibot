import { NextResponse } from "next/server";
import { getBrandById } from "@/lib/db";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  resolveHindsightConfig,
  retainBrandProfileToHindsight,
  retainPublishedContentToHindsight,
} from "@/lib/hindsightServer";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";
import type { BrandProfile, PublishedContent } from "@/types/marketing";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "hindsight_retain", 40, 60_000);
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
      kind: "brand" | "content" | "strategy_outcome" | "preference" | "raw";
      brand?: BrandProfile;
      contentItem?: PublishedContent;
      outcome?: {
        title: string;
        worked: boolean;
        platform: string;
        pillar: string;
        notes: string;
      };
      preference?: {
        rule: string;
        category?: string;
        createDirective?: boolean;
      };
      raw?: {
        content: string;
        documentId?: string;
        context?: string;
        tags?: string[];
        updateMode?: "replace" | "append";
      };
    };

    const brand = getBrandById(body.brandId || body.bankId);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    if (config.configError) {
      return NextResponse.json({ ok: false, error: config.configError }, { status: 503 });
    }
    const client = createHindsightClient(config);

    await ensureMarketingBank(client, config.bankId, body.brand?.name || brand.name);

    if (body.kind === "brand" && body.brand) {
      const res = await retainBrandProfileToHindsight(client, config.bankId, body.brand);
      return NextResponse.json({ ok: true, bankId: config.bankId, result: res });
    }

    if (body.kind === "content" && body.contentItem) {
      const res = await retainPublishedContentToHindsight(
        client,
        config.bankId,
        body.contentItem
      );
      return NextResponse.json({ ok: true, bankId: config.bankId, result: res });
    }

    if (body.kind === "strategy_outcome" && body.outcome) {
      const { title, worked, platform, pillar, notes } = body.outcome;
      const text = `Marketing Strategy Outcome (${worked ? "STRATEGY WORKED" : "STRATEGY DID NOT WORK"}): "${title}" on ${platform} (${pillar}). Details: ${notes}`;
      const res = await client.retain(config.bankId, text, {
        context: worked ? "Successful marketing strategy outcome" : "Failed marketing strategy outcome",
        tags: [
          worked ? "strategy_worked" : "strategy_did_not_work",
          "strategy",
          platform.toLowerCase(),
        ],
        metadata: {
          worked: String(worked),
          platform,
          pillar,
        },
        timestamp: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true, bankId: config.bankId, result: res });
    }

    if (body.kind === "preference" && body.preference) {
      const { rule, category = "user_preferences", createDirective = true } = body.preference;
      const res = await client.retain(config.bankId, `User Preference (${category}): ${rule}`, {
        context: "Explicit user preference or content constraint",
        tags: ["user_preferences", "brand_voice", category],
        timestamp: new Date().toISOString(),
      });
      if (createDirective) {
        await client.createDirective(
          config.bankId,
          `Preference ${Date.now()}`,
          rule,
          { priority: 90, isActive: true, tags: ["user_preferences", "brand_voice"] }
        );
      }
      return NextResponse.json({ ok: true, bankId: config.bankId, result: res });
    }

    if (body.kind === "raw" && body.raw?.content) {
      const res = await client.retain(config.bankId, body.raw.content, {
        documentId: body.raw.documentId,
        updateMode: body.raw.updateMode ?? (body.raw.documentId ? "replace" : undefined),
        context: body.raw.context ?? "Updated marketing memory",
        tags: body.raw.tags ?? ["marketing_memory"],
        timestamp: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true, bankId: config.bankId, result: res });
    }

    return NextResponse.json(
      { ok: false, error: "Invalid retain payload" },
      { status: 400 }
    );
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
