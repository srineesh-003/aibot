import { NextResponse } from "next/server";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "hindsight_reflect", 30, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      bankId?: string;
      query: string;
      context?: string;
    };

    if (!body.query?.trim()) {
      return NextResponse.json({ ok: false, error: "Query is required" }, { status: 400 });
    }

    const config = resolveHindsightConfig(req, body.bankId);
    if (config.configError) {
      return NextResponse.json({ ok: false, error: config.configError }, { status: 503 });
    }
    const client = createHindsightClient(config);

    const reflectRes = await client.reflect(config.bankId, body.query.trim(), {
      context: body.context,
      budget: "mid",
      includeFacts: true,
    });

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      text: reflectRes.text,
      basedOn: reflectRes.based_on ?? null,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message },
      { status: formatted.statusCode }
    );
  }
}
