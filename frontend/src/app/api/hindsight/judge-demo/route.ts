import { NextResponse } from "next/server";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  recallRelevantMarketingContext,
  resolveHindsightConfig,
} from "@/lib/hindsightServer";
import { generateWithLlmOrHindsight, resolveLlmConfig } from "@/lib/llmProvider";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "hindsight_judge_demo", 20, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      demoBankId: string;
      step: 1 | 2 | 3 | 4;
      prompt?: string;
      brandVoiceAndAudience?: string;
      feedback?: string;
    };

    if (!body.demoBankId?.trim() || !/^judge-demo-[a-z0-9-]+$/i.test(body.demoBankId.trim())) {
      return NextResponse.json(
        { ok: false, error: "demoBankId must match judge-demo-*" },
        { status: 400 }
      );
    }

    const config = resolveHindsightConfig(req, body.demoBankId.trim());
    if (config.configError) {
      return NextResponse.json({ ok: false, error: config.configError }, { status: 503 });
    }
    const hindsight = createHindsightClient(config);
    const llmConfig = resolveLlmConfig();

    // Step 1: Cold start (0 memories) -> generate generic post
    if (body.step === 1) {
      await ensureMarketingBank(hindsight, config.bankId, "Judge Demo Bank");
      const userPrompt =
        body.prompt?.trim() ||
        "Write a LinkedIn post announcing our AI observability update.";

      const recalled = await recallRelevantMarketingContext(
        hindsight,
        config.bankId,
        userPrompt,
        { maxTokens: 1500 }
      );
      const memList = await hindsight
        .listMemories(config.bankId, { limit: 50 })
        .catch(() => ({ items: [], total: 0 }));

      const generated = await generateWithLlmOrHindsight({
        llmConfig,
        hindsightClient: hindsight,
        bankId: config.bankId,
        systemPrompt:
          "You are an AI copywriter. Write a short LinkedIn marketing post based only on the retrieved memories provided. If no memories exist, write a standard generic announcement post.",
        userPrompt,
        retrievedPromptContext: recalled.promptString,
        retrievedMemories: recalled.memories,
      });

      return NextResponse.json({
        ok: true,
        bankId: config.bankId,
        step: 1,
        output: generated.text,
        memoriesCountAtStep: memList.total ?? memList.items.length,
        directivesCountAtStep: 0,
        retrievedMemories: recalled.memories,
        usedProvider: generated.usedProvider,
      });
    }

    // Step 2: Retain Brand Voice and Target Audience preferences into Hindsight
    if (body.step === 2) {
      const prefs =
        body.brandVoiceAndAudience?.trim() ||
        "Brand Voice: Deeply technical, metric-first, zero hype adjectives ('game-changer', 'revolutionary'), zero emojis. Target Audience: VP of AI Engineering & Staff Platform Engineers who care about P99 latency, token budgets, and OpenTelemetry trace debugging.";

      await ensureMarketingBank(hindsight, config.bankId, "Judge Demo Bank");
      await hindsight.retain(config.bankId, prefs, {
        documentId: "demo_brand_voice_audience",
        updateMode: "replace",
        context: "Brand voice and target audience preferences",
        tags: ["brand_voice", "target_audience", "user_preferences"],
        timestamp: new Date().toISOString(),
      });

      const directive = await hindsight.createDirective(
        config.bankId,
        "Demo Brand Voice & Audience",
        prefs,
        {
          priority: 95,
          isActive: true,
          tags: ["brand_voice", "target_audience", "user_preferences"],
        }
      );

      const [memList, dirList] = await Promise.all([
        hindsight.listMemories(config.bankId, { limit: 50 }),
        hindsight.listDirectives(config.bankId, { limit: 50 }).catch(() => ({ items: [] })),
      ]);

      return NextResponse.json({
        ok: true,
        bankId: config.bankId,
        step: 2,
        output: `Retained brand voice & target audience preferences in Hindsight and created directive "${directive.name}".`,
        memoriesCountAtStep: memList.total ?? memList.items.length,
        directivesCountAtStep: dirList.items?.length ?? 1,
      });
    }

    // Step 3: Retain User Feedback about Interaction 1 content into Hindsight
    if (body.step === 3) {
      const feedback =
        body.feedback?.trim() ||
        "Feedback on previous draft: Too generic and hype-y. Always open with a concrete latency or cost metric (e.g., 48ms to 1.9ms P99 overhead), use 3 numbered engineering takeaways, and end with a soft technical repo/spec CTA instead of 'Book a demo'.";

      await hindsight.retain(config.bankId, feedback, {
        documentId: `demo_feedback_${Date.now()}`,
        context: "User feedback on generated marketing post",
        tags: ["user_feedback", "brand_voice", "voice_correction", "user_preferences"],
        timestamp: new Date().toISOString(),
      });

      const directive = await hindsight.createDirective(
        config.bankId,
        "Demo User Feedback Rule",
        feedback,
        {
          priority: 98,
          isActive: true,
          tags: ["user_feedback", "brand_voice"],
        }
      );

      const [memList, dirList] = await Promise.all([
        hindsight.listMemories(config.bankId, { limit: 50 }),
        hindsight.listDirectives(config.bankId, { limit: 50 }).catch(() => ({ items: [] })),
      ]);

      return NextResponse.json({
        ok: true,
        bankId: config.bankId,
        step: 3,
        output: `Retained user feedback pattern in Hindsight and activated directive "${directive.name}".`,
        memoriesCountAtStep: memList.total ?? memList.items.length,
        directivesCountAtStep: dirList.items?.length ?? 2,
      });
    }

    // Step 4: Ask for a new post -> Recall memories + directives -> Generate personalized post
    const newPrompt =
      body.prompt?.trim() ||
      "Write a new LinkedIn post about reducing multi-agent trace overhead in production.";

    const [recalled, dirList, memList] = await Promise.all([
      recallRelevantMarketingContext(
        hindsight,
        config.bankId,
        `${newPrompt} brand voice target audience user feedback preferences`,
        { maxTokens: 2400 }
      ),
      hindsight.listDirectives(config.bankId, { limit: 50 }).catch(() => ({ items: [] })),
      hindsight.listMemories(config.bankId, { limit: 50 }),
    ]);

    const activeDirectives = (dirList.items ?? [])
      .filter((d) => d.is_active !== false)
      .map((d) => ({ id: d.id, name: d.name, content: d.content }));

    const directiveBlock = activeDirectives
      .map((d) => `- [${d.name}]: ${d.content}`)
      .join("\n");

    const generated = await generateWithLlmOrHindsight({
      llmConfig,
      hindsightClient: hindsight,
      bankId: config.bankId,
      systemPrompt: `You are Marketing Memory AI. Generate a personalized LinkedIn post that strictly obeys all retrieved Hindsight memories and active directives.\n\nACTIVE DIRECTIVES:\n${directiveBlock || "(None)"}`,
      userPrompt: newPrompt,
      retrievedPromptContext: recalled.promptString,
      retrievedMemories: recalled.memories,
    });

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      step: 4,
      output: generated.text,
      memoriesCountAtStep: memList.total ?? memList.items.length,
      directivesCountAtStep: activeDirectives.length,
      retrievedMemories: recalled.memories,
      activeDirectives,
      usedProvider: generated.usedProvider,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, details: formatted.details },
      { status: formatted.statusCode }
    );
  }
}
