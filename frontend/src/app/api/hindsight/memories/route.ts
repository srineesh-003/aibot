import { NextResponse } from "next/server";
import { getBrandById } from "@/lib/db";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";
import { checkRateLimit } from "@/lib/security";

export async function GET(req: Request) {
  const rate = checkRateLimit(req, "hindsight_memories_read", 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded.", items: [], directives: [], documents: [] },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const url = new URL(req.url);
  const bankOverride = url.searchParams.get("bankId") || undefined;
  const brand = getBrandById(bankOverride);
  const type = url.searchParams.get("type") || undefined;
  const q = url.searchParams.get("q") || undefined;
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || "50") || 50));

  const config = resolveHindsightConfig(req, brand.hindsightBankId);
  if (config.configError) {
    return NextResponse.json(
      { ok: false, bankId: config.bankId, error: config.configError, items: [], directives: [], documents: [] },
      { status: 503 }
    );
  }
  const client = createHindsightClient(config);

  try {
    const [memoriesRes, directivesRes, docsRes] = await Promise.all([
      client.listMemories(config.bankId, {
        limit: Number.isFinite(limit) ? limit : 50,
        type: type && type !== "all" ? type : undefined,
        q: q || undefined,
      }),
      client.listDirectives(config.bankId, { limit: 50 }).catch(() => ({ items: [] })),
      client.listDocuments(config.bankId, { limit: 50 }).catch(() => ({ items: [], total: 0 })),
    ]);

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      total: memoriesRes.total ?? memoriesRes.items.length,
      items: memoriesRes.items,
      directives: directivesRes.items ?? [],
      documents: docsRes.items ?? [],
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      {
        ok: false,
        bankId: config.bankId,
        error: formatted.message,
        items: [],
        directives: [],
        documents: [],
      },
      { status: formatted.statusCode }
    );
  }
}
