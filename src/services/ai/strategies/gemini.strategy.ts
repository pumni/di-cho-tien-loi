import { GoogleGenAI } from "@google/genai";
import { env } from "@/lib/env";
import { buildRecommendationPrompt } from "../prompt-builder";
import { RecommendationPostProcessor } from "../post-processor";
import type {
  IRecommendationStrategy,
  RawMealSuggestion,
  RecommendationContext,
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

export class GeminiStrategy implements IRecommendationStrategy {
  readonly name = "gemini" as const;
  private client: GoogleGenAI | null = null;

  constructor(
    private readonly postProcessor: RecommendationPostProcessor = new RecommendationPostProcessor(),
    private readonly apiKey: string = env.GEMINI_API_KEY,
    private readonly model: string = env.GEMINI_MODEL,
    private readonly timeoutMs: number = env.GEMINI_TIMEOUT_MS
  ) {}

  private getClient(): GoogleGenAI {
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }

  async recommend(context: RecommendationContext): Promise<RawMealSuggestion[]> {
    if (!this.apiKey) {
      throw new Error("GEMINI_API_KEY_MISSING");
    }

    const ai = this.getClient();
    const prompt = buildRecommendationPrompt(context);
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("GEMINI_TIMEOUT"));
      }, this.timeoutMs);
    });

    try {
      const callPromise = ai.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: MEAL_SUGGESTIONS_JSON_SCHEMA,
          temperature: 0.4,
          abortSignal: controller.signal,
        },
      });

      const response = await Promise.race([callPromise, timeoutPromise]);
      const text = response.text;
      if (!text) {
        throw new Error("GEMINI_EMPTY_RESPONSE");
      }

      return this.postProcessor.validateSchema(text);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
