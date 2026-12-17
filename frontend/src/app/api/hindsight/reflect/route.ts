import { NextResponse } from "next/server";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";

export async function POST(req: Request) {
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
