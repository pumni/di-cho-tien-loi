import { env } from "@/lib/env";
import { ProviderError } from "./provider-errors";
import { GeminiStrategy } from "./strategies/gemini.strategy";
import { OpenAICompatibleStrategy } from "./strategies/openai-compatible.strategy";
import type {
  AiProviderKind,
  IRecommendationStrategy,
  ProviderInfo,
  ProviderMetadata,
} from "./types";

export interface ProviderStrategyInput {
  kind: AiProviderKind;
  model: string;
  baseUrl?: string | null;
  apiKey?: string | null;
  displayName: string;
  configId?: string | null;
  configVersion?: string | null;
  timeoutMs?: number;
  allowPrivateEndpoints?: boolean;
}

export function createProviderStrategy(input: ProviderStrategyInput): IRecommendationStrategy {
  switch (input.kind) {
    case "gemini":
      return new GeminiStrategy({
        apiKey: input.apiKey ?? "",
        model: input.model,
        timeoutMs: input.timeoutMs ?? env.AI_PROVIDER_TIMEOUT_MS,
        displayName: input.displayName,
        configId: input.configId ?? null,
        configVersion: input.configVersion ?? null,
      });
    case "openai_compatible": {
      const baseUrl = input.baseUrl?.trim();
      if (!baseUrl) {
        throw new ProviderError(
          "PROVIDER_NOT_CONFIGURED",
          "OpenAI-compatible provider requires base URL"
        );
      }
      return new OpenAICompatibleStrategy({
        baseUrl,
        model: input.model,
        apiKey: input.apiKey ?? "",
        timeoutMs: input.timeoutMs ?? env.AI_PROVIDER_TIMEOUT_MS,
        displayName: input.displayName,
        configId: input.configId ?? null,
        configVersion: input.configVersion ?? null,
        allowPrivateEndpoints: input.allowPrivateEndpoints,
      });
    }
    default: {
      const exhaustive: never = input.kind;
      throw new ProviderError(
        "PROVIDER_NOT_CONFIGURED",
        `Unsupported provider kind: ${exhaustive}`
      );
    }
  }
}

export function metadataToProviderInfo(metadata: ProviderMetadata): ProviderInfo {
  return {
    kind: metadata.kind,
    model: metadata.model,
    displayName: metadata.displayName,
  };
}

/** Provider mặc định cấp hệ thống lấy từ biến môi trường (giữ tương thích ngược). */
export function createEnvDefaultStrategy(): IRecommendationStrategy | null {
  if (!env.GEMINI_API_KEY) return null;
  return new GeminiStrategy({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL,
    timeoutMs: env.GEMINI_TIMEOUT_MS,
    displayName: "Gemini (mặc định hệ thống)",
  });
}
