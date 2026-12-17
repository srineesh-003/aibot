import { NextResponse } from "next/server";
import {
  getBrandById,
  insertRetrievalLogInDb,
  insertStrategyInDb,
  listContentsInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";
import { resolveLlmConfig } from "@/lib/llmProvider";
import { assertSameOrigin, checkRateLimit, clampString } from "@/lib/security";
import { runContentStrategyAgent } from "@/lib/contentStrategyAgent";
import type { Platform } from "@/types/marketing";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "agent_strategy", 25, 60_000);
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
      goal: string;
      timeframeWeeks: number;
      platforms: Platform[];
    };

    const cleanGoal = clampString(body.goal, 500);
    if (!cleanGoal) {
      return NextResponse.json({ ok: false, error: "Goal is required" }, { status: 400 });
    }

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    const hindsight = createHindsightClient(config);
    const llmConfig = resolveLlmConfig();

    const result = await runContentStrategyAgent({
      hindsight,
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      llmConfig,
      brand,
      publishedContents: contents,
      goal: body.goal.trim(),
      timeframeWeeks: Math.max(1, Number(body.timeframeWeeks) || 4),
      platforms:
        Array.isArray(body.platforms) && body.platforms.length > 0
          ? body.platforms
          : ["LinkedIn", "X"],
    });

    insertStrategyInDb(brand.id, result.strategy);
    if (!result.strategy.hindsightOffline) {
      insertRetrievalLogInDb(brand.id, {
        id: `ret-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        sourceModule: "AI Content Strategy Agent",
        query: body.goal.trim(),
        recalledCount: result.retrievedMemories.length,
        memories: result.retrievedMemories,
      });
    }

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      hindsightOffline: result.strategy.hindsightOffline,
      hindsightWarning: result.strategy.hindsightWarning,
      usedProvider: result.usedProvider,
      retrievedMemories: result.retrievedMemories,
      strategy: result.strategy,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
