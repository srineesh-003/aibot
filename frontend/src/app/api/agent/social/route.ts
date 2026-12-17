import { NextResponse } from "next/server";
import {
  getBrandById,
  insertRetrievalLogInDb,
  insertSocialGenerationInDb,
  listContentsInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";
import { resolveLlmConfig } from "@/lib/llmProvider";
import { assertSameOrigin, checkRateLimit, clampString } from "@/lib/security";
import { runSocialContentGenerator } from "@/lib/socialGenerator";
import type { SocialGenerationTarget } from "@/types/marketing";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "agent_social", 30, 60_000);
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
      target: SocialGenerationTarget;
      topic: string;
      targetAudience?: string;
      objective?: string;
    };

    const topic = clampString(body.topic, 500);
    if (!topic) {
      return NextResponse.json({ ok: false, error: "Topic is required" }, { status: 400 });
    }

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    const hindsight = createHindsightClient(config);
    const llmConfig = resolveLlmConfig();

    const result = await runSocialContentGenerator({
      hindsight,
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      llmConfig,
      brand,
      publishedContents: contents,
      target: body.target || "LinkedIn Post",
      topic: body.topic.trim(),
      targetAudience:
        body.targetAudience?.trim() ||
        brand.audienceSegments[0]?.name ||
        "Target Decision Makers",
      objective:
        body.objective?.trim() ||
        "Drive high-intent engagement and qualified product interest",
    });

    insertSocialGenerationInDb(brand.id, result);
    if (!result.hindsightOffline) {
      insertRetrievalLogInDb(brand.id, {
        id: `ret-${Date.now()}`,
        timestamp: result.createdAt,
        sourceModule: "Social Media Studio",
        query: body.topic.trim(),
        recalledCount: result.retrievedMemories.length,
        memories: result.retrievedMemories,
      });
    }

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      hindsightOffline: result.hindsightOffline,
      hindsightWarning: result.hindsightWarning,
      generation: result,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
