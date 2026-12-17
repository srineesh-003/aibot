import { NextResponse } from "next/server";
import {
  createHindsightClient,
  formatHindsightError,
  resolveHindsightConfig,
  verifyHindsightBankConnection,
} from "@/lib/hindsightServer";
import { resolveLlmConfig } from "@/lib/llmProvider";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const bankOverride = url.searchParams.get("bankId") || undefined;
  const config = resolveHindsightConfig(req, bankOverride);
  const client = createHindsightClient(config);
  const llm = resolveLlmConfig();

  const serverConfig = {
    hindsightBaseUrl: config.baseUrl,
    hasHindsightApiKey: Boolean(config.apiKey),
    llmProvider: llm.provider,
    llmModel: llm.model ?? "hindsight-reflect",
  };

  try {
    const status = await verifyHindsightBankConnection(client, config.bankId, {
      autoCreateBank: true,
    });

    return NextResponse.json({
      connected: true,
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      version: status.version,
      bankInitialized: status.bankInitialized,
      totalMemories: status.totalMemories,
      totalDirectives: status.totalDirectives,
      serverConfig,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      {
        connected: false,
        baseUrl: config.baseUrl,
        bankId: config.bankId,
        bankInitialized: false,
        error: formatted.message,
        statusCode: formatted.statusCode,
        serverConfig,
      },
      { status: 200 }
    );
  }
}
