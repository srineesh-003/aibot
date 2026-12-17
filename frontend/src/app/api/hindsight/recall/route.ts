import { NextResponse } from "next/server";
import { getBrandById, insertRetrievalLogInDb } from "@/lib/db";
import {
  createHindsightClient,
  formatHindsightError,
  recallRelevantMarketingContext,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "hindsight_recall", 40, 60_000);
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
      query: string;
      tags?: string[];
      maxTokens?: number;
    };

    if (!body.query?.trim()) {
      return NextResponse.json({ ok: false, error: "Query is required" }, { status: 400 });
    }

    const brand = getBrandById(body.brandId);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    if (config.configError) {
      return NextResponse.json(
        { ok: false, error: config.configError, memories: [] },
        { status: 503 }
      );
    }
    const client = createHindsightClient(config);

    const recalled = await recallRelevantMarketingContext(
      client,
      config.bankId,
      body.query.trim(),
      { tags: body.tags, maxTokens: body.maxTokens }
    );

    insertRetrievalLogInDb(brand.id, {
      id: `ret-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      sourceModule: "Memory Recall Inspector",
      query: body.query.trim(),
      recalledCount: recalled.memories.length,
      memories: recalled.memories,
    });

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      memories: recalled.memories,
      isEmpty: recalled.memories.length === 0,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, memories: [] },
      { status: formatted.statusCode }
    );
  }
}
