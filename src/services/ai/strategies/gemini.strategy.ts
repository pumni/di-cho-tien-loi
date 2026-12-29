import { GoogleGenAI } from "@google/genai";
import { env } from "@/lib/env";
import { buildRecommendationPrompt } from "../prompt-builder";
import { RecommendationPostProcessor } from "../post-processor";
import type {
  IRecommendationStrategy,
  RawMealSuggestion,
  RecommendationContext,
} from "../types";

export class GeminiStrategy implements IRecommendationStrategy {
  readonly name = "gemini" as const;

  constructor(
    private readonly postProcessor: RecommendationPostProcessor = new RecommendationPostProcessor(),
    private readonly apiKey: string = env.GEMINI_API_KEY,
    private readonly model: string = env.GEMINI_MODEL,
    private readonly timeoutMs: number = env.GEMINI_TIMEOUT_MS
  ) {}

  async recommend(context: RecommendationContext): Promise<RawMealSuggestion[]> {
    if (!this.apiKey) {
      throw new Error("GEMINI_API_KEY_MISSING");
    }

    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const prompt = buildRecommendationPrompt(context);

    const callPromise = ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.4,
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("GEMINI_TIMEOUT")), this.timeoutMs)
    );

    const response = await Promise.race([callPromise, timeoutPromise]);
    const text = response.text;
    if (!text) {
      throw new Error("GEMINI_EMPTY_RESPONSE");
    }

    return this.postProcessor.validateSchema(text);
  }
}
