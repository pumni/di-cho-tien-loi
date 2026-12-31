import { ZodError } from "zod";
import { env } from "@/lib/env";
import { safeHttpRequest, UnsafeUrlError } from "@/lib/ssrf";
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

export interface OpenAICompatibleStrategyOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs?: number;
  displayName?: string;
  configId?: string | null;
  configVersion?: string | null;
  allowPrivateEndpoints?: boolean;
}

export function buildOpenAICompatibleEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

interface OpenAIChatResponse {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
}

/** Lấy text từ `choices[0].message.content` (hỗ trợ cả dạng mảng part của một số provider). */
export function extractOpenAIContent(payload: unknown): string | null {
  const data = payload as OpenAIChatResponse | null;
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts = content
      .map((part) => (part && typeof part === "object" ? (part as { text?: unknown }).text : null))
      .filter((part): part is string => typeof part === "string");
    if (parts.length > 0) return parts.join("\n");
  }
  return null;
}

export class OpenAICompatibleStrategy implements IRecommendationStrategy {
  readonly metadata: ProviderMetadata;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly allowPrivateEndpoints: boolean;
  private readonly postProcessor = new RecommendationPostProcessor();

  constructor(options: OpenAICompatibleStrategyOptions) {
    this.baseUrl = options.baseUrl.trim();
    this.apiKey = options.apiKey?.trim() ?? "";
    this.timeoutMs = options.timeoutMs ?? env.AI_PROVIDER_TIMEOUT_MS;
    this.allowPrivateEndpoints = options.allowPrivateEndpoints ?? env.AI_ALLOW_PRIVATE_ENDPOINTS;
    this.metadata = {
      kind: "openai_compatible",
      model: options.model,
      displayName: options.displayName ?? "OpenAI-compatible",
      configId: options.configId ?? null,
      configVersion: options.configVersion ?? null,
    };
  }

  async recommend(
    context: RecommendationContext,
    requestOptions: RecommendationRequestOptions = {}
  ): Promise<RawMealSuggestion[]> {
    if (!this.baseUrl || !this.metadata.model) {
      throw new ProviderError("PROVIDER_NOT_CONFIGURED", "Provider endpoint/model missing");
    }

    const endpoint = buildOpenAICompatibleEndpoint(this.baseUrl);
    const { systemInstruction, userPrompt } = buildRecommendationPromptParts(context, {
      wrapInObject: true,
      feedback: requestOptions.feedback,
    });
    const deadline =
      Date.now() + Math.min(this.timeoutMs, requestOptions.timeoutMs ?? this.timeoutMs);
    const headers: Record<string, string> = {};
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

    const send = (withResponseFormat: boolean) =>
      safeHttpRequest(endpoint, {
        method: "POST",
        headers,
        timeoutMs: Math.max(1, deadline - Date.now()),
        allowPrivate: this.allowPrivateEndpoints,
        body: JSON.stringify({
          model: this.metadata.model,
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.4,
          ...(withResponseFormat ? { response_format: { type: "json_object" } } : {}),
        }),
      });

    try {
      let response = await send(true);
      if (response.status === 400 && /response_format|json_object|json mode/i.test(response.body)) {
        // Một số provider tương thích OpenAI không hỗ trợ response_format — thử lại không kèm tham số này.
        response = await send(false);
      }
      if (response.status >= 400) {
        const detail = sanitizeProviderErrorDetail(response.body);
        console.error("[AI_PROVIDER_HTTP_ERROR]", {
          providerKind: this.metadata.kind,
          model: this.metadata.model,
          status: response.status,
          detail,
        });
        throw mapHttpStatusToProviderError(response.status, detail);
      }

      let payload: unknown;
      try {
        payload = JSON.parse(response.body);
      } catch {
        throw new ProviderError("PROVIDER_BAD_RESPONSE", "Provider returned non-JSON HTTP body");
      }
      const text = extractOpenAIContent(payload)?.trim();
      if (!text) {
        throw new ProviderError("PROVIDER_EMPTY_RESPONSE", "Provider returned empty content");
      }

      try {
        return this.postProcessor.validateSchema(text);
      } catch (err) {
        if (err instanceof SyntaxError) {
          throw new ProviderError("PROVIDER_INVALID_JSON", "Provider returned invalid JSON");
        }
        if (err instanceof ZodError) {
          throw new ProviderError(
            "PROVIDER_BAD_RESPONSE",
            "Provider JSON failed schema validation"
          );
        }
        throw err;
      }
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  private normalizeError(err: unknown): ProviderError {
    if (err instanceof ProviderError) return err;
    if (err instanceof UnsafeUrlError) {
      return new ProviderError("PROVIDER_UNSAFE_URL", err.message);
    }
    if (err instanceof Error) {
      if (err.message === "PROVIDER_TIMEOUT") {
        return new ProviderError("PROVIDER_TIMEOUT", "Provider request timed out");
      }
      const code = (err as { code?: unknown }).code;
      if (code === "ETIMEDOUT" || code === "ESOCKETTIMEDOUT") {
        return new ProviderError("PROVIDER_TIMEOUT", "Provider request timed out");
      }
    }
    return new ProviderError("PROVIDER_UNAVAILABLE", "Could not reach AI provider");
  }
}
