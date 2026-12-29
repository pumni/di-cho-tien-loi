import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, aiRecommendationCache } from "@/db/schema";
import type { CatalogAliasIndex } from "@/lib/ingredient-matcher";
import { RecommendationPostProcessor } from "./post-processor";
import { GeminiStrategy } from "./strategies/gemini.strategy";
import { RuleBasedFallbackStrategy } from "./strategies/rule-based.strategy";
import type {
  IRecommendationStrategy,
  RecommendationContext,
  RecommendationResult,
  VerifiedMealSuggestion,
} from "./types";

const CACHE_TTL_MINUTES = 20;
const DISCLAIMER =
  "Gợi ý mang tính tham khảo; vui lòng kiểm tra kỹ thành phần dị ứng trước khi chế biến.";

export class MealRecommendationFacade {
  constructor(
    private readonly primaryStrategy: IRecommendationStrategy = new GeminiStrategy(),
    private readonly fallbackStrategy: IRecommendationStrategy = new RuleBasedFallbackStrategy(),
    private readonly postProcessor: RecommendationPostProcessor = new RecommendationPostProcessor(),
    private readonly options: { disablePersistence?: boolean } = {}
  ) {}

  buildContextHash(context: RecommendationContext): string {
    const payload = {
      fridge: context.fridgeItems
        .map((i) => `${i.normalizedName}:${i.quantity}:${i.unitCode}:${i.expiryDate}`)
        .sort(),
      servings: context.servings,
      maxPrepMinutes: context.maxPrepMinutes,
      cuisinePreference: context.cuisinePreference,
      dietType: context.dietType ?? "balanced",
      prioritizeExpiring: context.prioritizeExpiring,
      allergies: [...context.allergies].sort(),
    };
    return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  async getRecommendations(
    context: RecommendationContext,
    userId: string | null,
    forceRefresh = false,
    catalogIndex?: CatalogAliasIndex
  ): Promise<RecommendationResult> {
    const start = Date.now();
    const contextHash = this.buildContextHash(context);

    // 1. Check cache
    if (!forceRefresh && !this.options.disablePersistence) {
      const [cached] = await db
        .select()
        .from(aiRecommendationCache)
        .where(
          and(
            eq(aiRecommendationCache.householdId, context.householdId),
            eq(aiRecommendationCache.contextHash, contextHash),
            gt(aiRecommendationCache.expiresAt, new Date())
          )
        )
        .limit(1);

      if (cached) {
        await this.logCall(context.householdId, userId, "cache", Date.now() - start, true, null);
        return {
          source: "cache",
          notice: null,
          disclaimer: DISCLAIMER,
          suggestions: cached.responsePayload as VerifiedMealSuggestion[],
        };
      }
    }

    // 2. Primary strategy (Gemini)
    try {
      const raw = await this.primaryStrategy.recommend(context);
      const matched = this.postProcessor.matchWithFridge(raw, context.fridgeItems, catalogIndex);
      const safe = this.postProcessor.filterAllergies(matched, context.allergies);

      if (safe.length === 0) {
        throw new Error("ALL_FILTERED_BY_ALLERGY");
      }

      if (!this.options.disablePersistence) {
        const expiresAt = new Date(Date.now() + CACHE_TTL_MINUTES * 60 * 1000);
        await db
          .insert(aiRecommendationCache)
          .values({
            householdId: context.householdId,
            contextHash,
            responsePayload: safe,
            source: "gemini",
            expiresAt,
          })
          .onConflictDoUpdate({
            target: [aiRecommendationCache.householdId, aiRecommendationCache.contextHash],
            set: { responsePayload: safe, source: "gemini", expiresAt },
          });

        await this.logCall(context.householdId, userId, "gemini", Date.now() - start, true, null);
      }

      return {
        source: "gemini",
        notice: null,
        disclaimer: DISCLAIMER,
        suggestions: safe,
      };
    } catch (err) {
      const errorCode = err instanceof Error ? err.message.slice(0, 80) : "UNKNOWN_AI_ERROR";

      // 3. Fallback strategy (Rule-based)
      const fallbackRaw = await this.fallbackStrategy.recommend(context);
      const fallbackMatched = this.postProcessor.matchWithFridge(
        fallbackRaw,
        context.fridgeItems,
        catalogIndex
      );
      const fallbackSafe = this.postProcessor.filterAllergies(fallbackMatched, context.allergies);

      if (!this.options.disablePersistence) {
        await this.logCall(
          context.householdId,
          userId,
          "fallback_rule_based",
          Date.now() - start,
          false,
          errorCode
        );
      }

      return {
        source: "fallback_rule_based",
        notice:
          "Dịch vụ AI (Gemini) tạm thời không khả dụng — hệ thống đang hiển thị gợi ý từ kho công thức sẵn có.",
        disclaimer: DISCLAIMER,
        suggestions: fallbackSafe,
      };
    }
  }

  private async logCall(
    householdId: string,
    userId: string | null,
    source: "gemini" | "cache" | "fallback_rule_based",
    latencyMs: number,
    isSuccess: boolean,
    errorCode: string | null
  ) {
    try {
      await db.insert(aiCallLogs).values({
        householdId,
        userId,
        source,
        latencyMs,
        isSuccess,
        errorCode,
      });
    } catch (e) {
      console.error("[AI_LOG_ERROR]", e);
    }
  }
}
