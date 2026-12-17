import type { HindsightClient } from "@vectorize-io/hindsight-client";
import type { RetrievedMemorySummary } from "./hindsightServer";

export interface LlmConfig {
  provider: "openai" | "gemini" | "anthropic" | "hindsight_reflect";
  apiKey?: string;
  model?: string;
}

export function resolveLlmConfig(): LlmConfig {
  // Read LLM API keys strictly from server environment variables
  if (process.env.OPENAI_API_KEY?.trim()) {
    return {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY.trim(),
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    return {
      provider: "gemini",
      apiKey: process.env.GEMINI_API_KEY.trim(),
      model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    };
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    return {
      provider: "anthropic",
      apiKey: process.env.ANTHROPIC_API_KEY.trim(),
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-3-5-sonnet-latest",
    };
  }

  return { provider: "hindsight_reflect" };
}

export async function generateWithLlmOrHindsight(params: {
  llmConfig: LlmConfig;
  hindsightClient: HindsightClient;
  bankId: string;
  systemPrompt: string;
  userPrompt: string;
  retrievedPromptContext: string;
  retrievedMemories: RetrievedMemorySummary[];
  responseSchema?: Record<string, unknown>;
  hindsightOffline?: boolean;
  offlineFallback?: () => { text: string; structured: Record<string, unknown> };
}): Promise<{
  text: string;
  structured?: Record<string, unknown> | null;
  usedProvider: string;
  hindsightOffline?: boolean;
}> {
  const {
    llmConfig,
    hindsightClient,
    bankId,
    systemPrompt,
    userPrompt,
    retrievedPromptContext,
    responseSchema,
    hindsightOffline,
    offlineFallback,
  } = params;

  const memoryHeader = hindsightOffline
    ? "(HINDSIGHT OFFLINE — 0 Hindsight memories recalled. Use strictly the SQLite Brand Profile and Published History above; do NOT claim any Hindsight memories were used.)"
    : retrievedPromptContext || "(No prior memories retrieved from Hindsight bank yet.)";

  const fullUserMessage = [
    "### RETRIEVED HINDSIGHT MEMORIES (Recall Output)",
    memoryHeader,
    "",
    "### USER REQUEST",
    userPrompt,
  ].join("\n");

  if (llmConfig.provider === "openai" && llmConfig.apiKey) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${llmConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: llmConfig.model || "gpt-4o-mini",
        temperature: 0.5,
        response_format: responseSchema ? { type: "json_object" } : undefined,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: fullUserMessage },
        ],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API error (${res.status}): ${errText}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content ?? "";
    let structured: Record<string, unknown> | null = null;
    if (responseSchema && content) {
      try {
        structured = JSON.parse(content) as Record<string, unknown>;
      } catch {
        structured = null;
      }
    }
    return {
      text: content,
      structured,
      usedProvider: `openai/${llmConfig.model || "gpt-4o-mini"}`,
    };
  }

  if (llmConfig.provider === "gemini" && llmConfig.apiKey) {
    const model = llmConfig.model || "gemini-2.5-flash";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(llmConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: fullUserMessage }] }],
          generationConfig: {
            temperature: 0.5,
            ...(responseSchema ? { responseMimeType: "application/json" } : {}),
          },
        }),
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    let structured: Record<string, unknown> | null = null;
    if (responseSchema && content) {
      try {
        structured = JSON.parse(content) as Record<string, unknown>;
      } catch {
        structured = null;
      }
    }
    return {
      text: content,
      structured,
      usedProvider: `gemini/${model}`,
    };
  }

  if (llmConfig.provider === "anthropic" && llmConfig.apiKey) {
    const model = llmConfig.model || "claude-3-5-sonnet-latest";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": llmConfig.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1600,
        system: systemPrompt,
        messages: [{ role: "user", content: fullUserMessage }],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Anthropic API error (${res.status}): ${errText}`);
    }
    const json = (await res.json()) as {
      content?: Array<{ text?: string }>;
    };
    const content = json.content?.[0]?.text ?? "";
    let structured: Record<string, unknown> | null = null;
    if (responseSchema && content) {
      try {
        const match = content.match(/\{[\s\S]*\}/);
        structured = match ? (JSON.parse(match[0]) as Record<string, unknown>) : null;
      } catch {
        structured = null;
      }
    }
    return {
      text: content,
      structured,
      usedProvider: `anthropic/${model}`,
    };
  }

  // Fallback: Use Hindsight's built-in Reflect LLM engine when online;
  // otherwise use caller's honest SQLite-only fallback without crashing.
  if (!hindsightOffline) {
    try {
      const reflectRes = await hindsightClient.reflect(bankId, userPrompt, {
        context: systemPrompt,
        budget: "mid",
        includeFacts: true,
        responseSchema,
      });

      return {
        text: reflectRes.text,
        structured: reflectRes.structured_output ?? null,
        usedProvider: "hindsight/reflect-llm",
        hindsightOffline: false,
      };
    } catch (err) {
      if (!offlineFallback) {
        throw err;
      }
    }
  }

  if (offlineFallback) {
    const fb = offlineFallback();
    return {
      text: fb.text,
      structured: fb.structured,
      usedProvider: "offline-sqlite-fallback",
      hindsightOffline: true,
    };
  }

  throw new Error(
    "Hindsight is offline and no external LLM API key (OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY) is configured."
  );
}
