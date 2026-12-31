import { GoogleGenAI } from "@google/genai";
import { env } from "@/lib/env";
import { RecommendationPostProcessor } from "../post-processor";
import { buildRecommendationPromptParts } from "../prompt-builder";
import {
  mapHttpStatusToProviderError,
  ProviderError,
  sanitizeProviderErrorDetail,
} from "../provider-errors";
import type {
  IRecommendationStrategy,
  ProviderMetadata,
  RawMealSuggestion,
  RecommendationContext,
  RecommendationRequestOptions,
} from "../types";

const MEAL_SUGGESTIONS_JSON_SCHEMA = {
  type: "array",
  minItems: 1,
  maxItems: 6,
  items: {
    type: "object",
    required: ["title", "description", "prepMinutes", "servings", "ingredients", "steps"],
    properties: {
      title: { type: "string" },
      description: { type: "string" },
      prepMinutes: { type: "integer" },
      servings: { type: "integer" },
      ingredients: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          required: ["name", "quantity", "unitCode"],
          properties: {
            name: { type: "string" },
            quantity: { type: "number" },
            unitCode: { type: "string" },
          },
        },
      },
      steps: {
        type: "array",
        minItems: 1,
        items: { type: "string" },
      },
      allergenTags: {
        type: "array",
        items: { type: "string" },
      },
    },
  },
} as const;

export interface GeminiStrategyOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  displayName?: string;
  configId?: string | null;
  configVersion?: string | null;
}

export class GeminiStrategy implements IRecommendationStrategy {
  readonly metadata: ProviderMetadata;
  private client: GoogleGenAI | null = null;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly postProcessor: RecommendationPostProcessor;

  constructor(options: GeminiStrategyOptions = {}) {
    this.apiKey = options.apiKey ?? env.GEMINI_API_KEY;
    this.timeoutMs = options.timeoutMs ?? env.GEMINI_TIMEOUT_MS;
    this.postProcessor = new RecommendationPostProcessor();
    this.metadata = {
      kind: "gemini",
      model: options.model ?? env.GEMINI_MODEL,
      displayName: options.displayName ?? "Gemini",
      configId: options.configId ?? null,
      configVersion: options.configVersion ?? null,
    };
  }

  private getClient(): GoogleGenAI {
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }

  async recommend(
    context: RecommendationContext,
    requestOptions: RecommendationRequestOptions = {}
  ): Promise<RawMealSuggestion[]> {
    if (!this.apiKey) {
      throw new ProviderError("PROVIDER_NOT_CONFIGURED", "Gemini API key is missing");
    }

    const ai = this.getClient();
    const { systemInstruction, userPrompt } = buildRecommendationPromptParts(context, {
      feedback: requestOptions.feedback,
    });
    const controller = new AbortController();
    const timeoutMs = Math.min(this.timeoutMs, requestOptions.timeoutMs ?? this.timeoutMs);
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new ProviderError("PROVIDER_TIMEOUT", "Gemini request timed out"));
      }, timeoutMs);
    });

    try {
      const callPromise = ai.models.generateContent({
        model: this.metadata.model,
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseJsonSchema: MEAL_SUGGESTIONS_JSON_SCHEMA,
          temperature: 0.4,
          abortSignal: controller.signal,
        },
      });

      const response = await Promise.race([callPromise, timeoutPromise]);
      const text = response.text;
      if (!text) {
        throw new ProviderError("PROVIDER_EMPTY_RESPONSE", "Gemini returned empty response");
      }

      try {
        return this.postProcessor.validateSchema(text);
      } catch (err) {
        if (err instanceof SyntaxError) {
          throw new ProviderError("PROVIDER_INVALID_JSON", "Gemini returned invalid JSON");
        }
        throw new ProviderError(
          "PROVIDER_BAD_RESPONSE",
          "Gemini response failed schema validation"
        );
      }
    } catch (err) {
      throw this.normalizeError(err);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private normalizeError(err: unknown): ProviderError {
    if (err instanceof ProviderError) return err;
    const status = (err as { status?: unknown } | null)?.status;
    if (typeof status === "number" && status >= 400) {
      const detail = sanitizeProviderErrorDetail(err instanceof Error ? err.message : err);
      console.error("[AI_PROVIDER_HTTP_ERROR]", {
        providerKind: this.metadata.kind,
        model: this.metadata.model,
        status,
        detail,
      });
      return mapHttpStatusToProviderError(status, detail);
    }
    const message = err instanceof Error ? err.message.toLowerCase() : "";
    if (message.includes("abort") || message.includes("timeout")) {
      return new ProviderError("PROVIDER_TIMEOUT", "Gemini request timed out");
    }
    if (message.includes("429") || message.includes("quota") || message.includes("rate limit")) {
      return new ProviderError("PROVIDER_RATE_LIMIT", "Gemini rate limited the request");
    }
    if (message.includes("401") || message.includes("403") || message.includes("api key")) {
      return new ProviderError("PROVIDER_AUTH", "Gemini rejected credentials");
    }
    return new ProviderError("PROVIDER_UNAVAILABLE", "Gemini request failed");
  }
}
