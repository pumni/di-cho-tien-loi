import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, aiRecommendationCache } from "@/db/schema";
import type { CatalogAliasIndex } from "@/lib/ingredient-matcher";
import { RecommendationPostProcessor } from "./post-processor";
import { getSafeErrorCode, ProviderError } from "./provider-errors";
import { createEnvDefaultStrategy, metadataToProviderInfo } from "./provider-factory";
import { RuleBasedFallbackStrategy } from "./strategies/rule-based.strategy";
import type {
  AiProviderKind,
  IRecommendationStrategy,
  ProviderInfo,
  ProviderMetadata,
  RecommendationContext,
  RecommendationGenerator,
  RecommendationResult,
  VerifiedMealSuggestion,
} from "./types";
import { isAiProviderKind } from "./types";

const CACHE_TTL_MINUTES = 20;
const PROMPT_SCHEMA_VERSION = "meal-suggestions-v2-schema-v1";
const DEFAULT_OVERALL_TIMEOUT_MS = 20_000;
const DISCLAIMER =
  "Gợi ý mang tính tham khảo; vui lòng kiểm tra kỹ thành phần dị ứng trước khi chế biến.";

export interface FacadeOptions {
  disablePersistence?: boolean;
  overallTimeoutMs?: number;
}

export class MealRecommendationFacade {
  private readonly strategies: IRecommendationStrategy[];
  private readonly fallbackStrategy: RecommendationGenerator;
  private readonly postProcessor: RecommendationPostProcessor;
  private readonly options: FacadeOptions;
  private readonly providerFingerprint: string;

  constructor(
    strategy?: IRecommendationStrategy | null,
    fallbackStrategy: RecommendationGenerator = new RuleBasedFallbackStrategy(),
    postProcessor: RecommendationPostProcessor = new RecommendationPostProcessor(),
    options: FacadeOptions = {}
  ) {
    if (strategy === undefined) {
      const envDefault = createEnvDefaultStrategy();
      this.strategies = envDefault ? [envDefault] : [];
    } else if (strategy === null) {
      this.strategies = [];
    } else {
      this.strategies = [strategy];
    }
    this.fallbackStrategy = fallbackStrategy;
    this.postProcessor = postProcessor;
    this.options = options;
    this.providerFingerprint = this.buildProviderFingerprint();
  }

  private buildProviderFingerprint(): string {
    if (this.strategies.length === 0) return "none";
    return this.strategies
      .map(
        (s) =>
          `${s.metadata.kind}:${s.metadata.model}:${s.metadata.configId ?? "system"}:${s.metadata.configVersion ?? "default"}:${s.metadata.displayName}`
      )
      .join("|");
  }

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
      provider: this.providerFingerprint,
      promptSchemaVersion: PROMPT_SCHEMA_VERSION,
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
        const provider = this.providerFromCacheRow(cached);
        await this.logCall(
          context.householdId,
          userId,
          "cache",
          Date.now() - start,
          true,
          null,
          provider
        );
        return {
          source: "cache",
          provider,
          notice: null,
          disclaimer: DISCLAIMER,
          suggestions: cached.responsePayload as VerifiedMealSuggestion[],
        };
      }
    }

    // 2. Try the provider selected by the household.
    const overallTimeoutMs = this.options.overallTimeoutMs ?? DEFAULT_OVERALL_TIMEOUT_MS;
    let lastErrorCode = "PROVIDER_NOT_CONFIGURED";
    let lastProvider: ProviderMetadata | null = null;

    for (const strategy of this.strategies) {
      const provider = strategy.metadata;
      if (Date.now() - start >= overallTimeoutMs) {
        lastErrorCode = "PROVIDER_TIMEOUT";
        break;
      }
      lastProvider = provider;
      const attemptStart = Date.now();
      try {
        const remainingMs = Math.max(1, overallTimeoutMs - (attemptStart - start));
        const raw = await strategy.recommend(context, { timeoutMs: remainingMs });
        const matched = this.postProcessor.matchWithFridge(raw, context.fridgeItems, catalogIndex);
        const safe = this.postProcessor.filterAllergies(matched, context.allergies);

        if (safe.length === 0) {
          throw new ProviderError(
            "ALL_FILTERED_BY_ALLERGY",
            "All AI suggestions were removed by allergy filter"
          );
        }

        if (!this.options.disablePersistence) {
          await this.persistSuccess(context.householdId, contextHash, safe, provider);
          await this.logCall(
            context.householdId,
            userId,
            "ai",
            Date.now() - attemptStart,
            true,
            null,
            provider
          );
        }

        return {
          source: "ai",
          provider: metadataToProviderInfo(provider),
          notice: null,
          disclaimer: DISCLAIMER,
          suggestions: safe,
        };
      } catch (err) {
        lastErrorCode = getSafeErrorCode(err);
        if (!this.options.disablePersistence) {
          await this.logCall(
            context.householdId,
            userId,
            "ai",
            Date.now() - attemptStart,
            false,
            lastErrorCode,
            provider
          );
        }
      }
    }

    // 3. Rule-based fallback (always available)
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
        lastErrorCode,
        null
      );
    }

    const providerLabel = lastProvider ? ` (${lastProvider.displayName})` : "";
    const fallbackSuffix = " Hệ thống đang hiển thị gợi ý từ kho công thức sẵn có.";
    const notice =
      lastErrorCode === "ALL_FILTERED_BY_ALLERGY"
        ? fallbackSafe.length > 0
          ? `AI${providerLabel} đã trả về món bị bộ lọc dị ứng loại bỏ.${fallbackSuffix}`
          : `AI${providerLabel} đã trả về món bị bộ lọc dị ứng loại bỏ và hiện chưa có công thức sẵn có phù hợp.`
        : lastErrorCode === "PROVIDER_TIMEOUT"
          ? `Dịch vụ AI${providerLabel} phản hồi quá thời gian chờ.${fallbackSuffix}`
          : lastErrorCode === "PROVIDER_RATE_LIMIT"
            ? `Dịch vụ AI${providerLabel} đang giới hạn tần suất hoặc hết hạn mức.${fallbackSuffix}`
            : lastErrorCode === "PROVIDER_AUTH"
              ? `API key của dịch vụ AI${providerLabel} không hợp lệ hoặc không có quyền truy cập model.${fallbackSuffix}`
              : lastErrorCode === "PROVIDER_MODEL_NOT_FOUND"
                ? `Không tìm thấy model của dịch vụ AI${providerLabel}. Hãy kiểm tra model ID.${fallbackSuffix}`
                : this.strategies.length === 0
                  ? "Chưa có nhà cung cấp AI khả dụng cho gia đình — hệ thống đang hiển thị gợi ý từ kho công thức sẵn có."
                  : `Dịch vụ AI${providerLabel} tạm thời không khả dụng — hệ thống đang hiển thị gợi ý từ kho công thức sẵn có.`;

    return {
      source: "fallback_rule_based",
      provider: null,
      notice,
      disclaimer: DISCLAIMER,
      suggestions: fallbackSafe,
    };
  }

  private providerFromCacheRow(row: {
    providerKind: string | null;
    providerModel: string | null;
    providerLabel: string | null;
  }): ProviderInfo | null {
    if (!row.providerKind || !row.providerModel || !isAiProviderKind(row.providerKind)) return null;
    const kind: AiProviderKind = row.providerKind;
    return {
      kind,
      model: row.providerModel,
      displayName: row.providerLabel ?? (kind === "gemini" ? "Gemini" : "OpenAI-compatible"),
    };
  }

  private async persistSuccess(
    householdId: string,
    contextHash: string,
    suggestions: VerifiedMealSuggestion[],
    provider: ProviderMetadata
  ): Promise<void> {
    try {
      const expiresAt = new Date(Date.now() + CACHE_TTL_MINUTES * 60 * 1000);
      const values = {
        responsePayload: suggestions,
        source: "ai",
        providerKind: provider.kind,
        providerModel: provider.model,
        providerLabel: provider.displayName,
        expiresAt,
      };
      await db
        .insert(aiRecommendationCache)
        .values({ householdId, contextHash, ...values })
        .onConflictDoUpdate({
          target: [aiRecommendationCache.householdId, aiRecommendationCache.contextHash],
          set: values,
        });
    } catch (err) {
      // Lỗi ghi cache không được biến một kết quả AI hợp lệ thành fallback.
      console.error("[AI_CACHE_WRITE_ERROR]", err);
    }
  }

  private async logCall(
    householdId: string,
    userId: string | null,
    source: "ai" | "cache" | "fallback_rule_based",
    latencyMs: number,
    isSuccess: boolean,
    errorCode: string | null,
    provider: ProviderMetadata | null
  ) {
    try {
      await db.insert(aiCallLogs).values({
        householdId,
        userId,
        source,
        providerKind: provider?.kind ?? null,
        providerModel: provider?.model ?? null,
        providerLabel: provider?.displayName ?? null,
        latencyMs,
        isSuccess,
        errorCode,
      });
    } catch (e) {
      console.error("[AI_LOG_ERROR]", e);
    }
  }
}
