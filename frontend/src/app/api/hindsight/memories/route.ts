import { NextResponse } from "next/server";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const bankOverride = url.searchParams.get("bankId") || undefined;
  const type = url.searchParams.get("type") || undefined;
  const q = url.searchParams.get("q") || undefined;
  const limit = Number(url.searchParams.get("limit") || "50");

  const config = resolveHindsightConfig(req, bankOverride);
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
