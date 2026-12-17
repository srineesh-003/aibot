import { NextResponse } from "next/server";
import {
  computeDynamicGapsFromDb,
  computeLearningCurveFromDb,
  getAnalyticsReportInDb,
  getBrandById,
  listBrands,
  listCalendarInDb,
  listChatMessagesInDb,
  listContentsInDb,
  listRecommendationsInDb,
  listRetrievalLogsInDb,
  listSocialGenerationsInDb,
  listStrategiesInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  resolveHindsightConfig,
  verifyHindsightBankConnection,
} from "@/lib/hindsightServer";
import { resolveLlmConfig } from "@/lib/llmProvider";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const requestedBrandId = url.searchParams.get("brandId") || undefined;

  const brands = listBrands();
  const brand = getBrandById(requestedBrandId);
  const contents = listContentsInDb(brand.id);
  const gaps = computeDynamicGapsFromDb(brand.id);
  const recommendations = listRecommendationsInDb(brand.id);
  const strategies = listStrategiesInDb(brand.id);
  const calendar = listCalendarInDb(brand.id);
  const chatMessages = listChatMessagesInDb(brand.id);
  const socialGenerations = listSocialGenerationsInDb(brand.id);
  const analyticsReport = getAnalyticsReportInDb(brand.id);
  const recentRetrievals = listRetrievalLogsInDb(brand.id);

  let liveMemoryCount = 0;
  let liveDirectivesCount = 0;
  let hindsightConnected = false;

  const config = resolveHindsightConfig(req, brand.hindsightBankId);

  try {
    const hindsight = createHindsightClient(config);
    const status = await verifyHindsightBankConnection(hindsight, config.bankId, {
      autoCreateBank: false,
    });
    hindsightConnected = true;
    liveMemoryCount = status.totalMemories;
    liveDirectivesCount = status.totalDirectives;
  } catch {
    hindsightConnected = false;
    liveMemoryCount = 0;
    liveDirectivesCount = 0;
  }

  const learningCurve = computeLearningCurveFromDb(
    brand.id,
    liveMemoryCount,
    liveDirectivesCount,
    hindsightConnected
  );
  const llm = resolveLlmConfig();

  return NextResponse.json({
    ok: true,
    brands,
    brand,
    contents,
    gaps,
    recommendations,
    strategies,
    calendar,
    chatMessages,
    socialGenerations,
    analyticsReport,
    recentRetrievals,
    learningCurve,
    serverConfig: {
      hindsightBaseUrl: config.baseUrl,
      hasHindsightApiKey: Boolean(config.apiKey),
      llmProvider: llm.provider,
      llmModel: llm.model ?? "hindsight-reflect",
    },
  });
}
