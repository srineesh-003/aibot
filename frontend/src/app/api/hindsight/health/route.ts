import { NextResponse } from "next/server";
import {
  createHindsightClient,
  formatHindsightError,
  HindsightDegradedAuthError,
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
    isVercelRuntime: config.isVercelRuntime,
    llmProvider: llm.provider,
    llmModel: llm.model ?? "hindsight-reflect",
  };

  try {
    const status = await verifyHindsightBankConnection(client, config.bankId, {
      autoCreateBank: true,
      configError: config.configError,
    });

    return NextResponse.json({
      connected: true,
      connectionState: "connected",
      baseUrl: config.baseUrl,
      bankId: config.bankId,
      version: status.version,
      bankInitialized: status.bankInitialized,
      isVercelRuntime: config.isVercelRuntime,
      totalMemories: status.totalMemories,
      totalDirectives: status.totalDirectives,
      serverConfig,
    });
  } catch (err) {
    if (err instanceof HindsightDegradedAuthError) {
      return NextResponse.json(
        {
          connected: false,
          connectionState: "degraded",
          baseUrl: config.baseUrl,
          bankId: config.bankId,
          version: err.version,
          bankInitialized: false,
          isVercelRuntime: config.isVercelRuntime,
          totalMemories: 0,
          totalDirectives: 0,
          error: err.message,
          statusCode: err.statusCode,
          serverConfig,
        },
        { status: 200 }
      );
    }

    const formatted = formatHindsightError(err);
    console.error(`[Hindsight] Health check disconnected (${config.baseUrl}): ${formatted.message}`);
    return NextResponse.json(
      {
        connected: false,
        connectionState: "disconnected",
        baseUrl: config.baseUrl,
        bankId: config.bankId,
        bankInitialized: false,
        isVercelRuntime: config.isVercelRuntime,
        totalMemories: 0,
        totalDirectives: 0,
        error: "Hindsight unreachable — running in SQLite fallback mode.",
        statusCode: formatted.statusCode,
        serverConfig,
      },
      { status: 200 }
    );
  }
}
