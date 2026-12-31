import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, aiRecommendationCache } from "@/db/schema";
import type { CatalogAliasIndex } from "@/lib/ingredient-matcher";
import {
  buildAllergySubstitutionHint,
  findFridgeItemAllergy,
  normalizeAllergies,
} from "./allergies";
import { RecommendationPostProcessor } from "./post-processor";
import { clampMaxSuggestions } from "./prompt-builder";
import { getSafeErrorCode, ProviderError } from "./provider-errors";
import { createEnvDefaultStrategy, metadataToProviderInfo } from "./provider-factory";
import { RuleBasedFallbackStrategy } from "./strategies/rule-based.strategy";
import type {
  AiProviderKind,
  ExcludedFridgeItem,
  FilteredMealSuggestion,
  IRecommendationStrategy,
  ProviderInfo,
  ProviderMetadata,
  RecommendationContext,
  RecommendationContextSummary,
  RecommendationGenerator,
  RecommendationResult,
  VerifiedMealSuggestion,
} from "./types";
import { isAiProviderKind } from "./types";

const CACHE_TTL_MINUTES = 20;
const PROMPT_SCHEMA_VERSION = "meal-suggestions-v3-schema-v2";
const DEFAULT_OVERALL_TIMEOUT_MS = 20_000;
const RETRY_MIN_BUDGET_MS = 6_000;
const DISCLAIMER =
  "Gợi ý mang tính tham khảo; vui lòng kiểm tra kỹ thành phần dị ứng trước khi chế biến.";

interface CachedRecommendationPayload {
  suggestions: VerifiedMealSuggestion[];
  filteredSuggestions?: FilteredMealSuggestion[];
  retriedForAllergy?: boolean;
}

export interface FacadeOptions {
  disablePersistence?: boolean;
  overallTimeoutMs?: number;
}

function formatProviderName(provider: ProviderMetadata | null): string {
  if (!provider) return "dịch vụ AI";
  return `AI ${provider.displayName}`;
}

function summarizeFilteredAllergies(filtered: FilteredMealSuggestion[]): string {
  const terms = Array.from(new Set(filtered.flatMap((item) => item.matchedTerms)));
  return terms.slice(0, 4).join(", ");
}

function rankAndCapSuggestions(
  suggestions: VerifiedMealSuggestion[],
  prioritizeExpiring: boolean,
  maxSuggestions: number
): VerifiedMealSuggestion[] {
  return [...suggestions]
    .sort((a, b) => {
      if (prioritizeExpiring && b.usesExpiringItems.length !== a.usesExpiringItems.length) {
        return b.usesExpiringItems.length - a.usesExpiringItems.length;
      }
      return b.matchRatio - a.matchRatio;
    })
    .slice(0, maxSuggestions);
}

function buildAllergyRetryFeedback(
  filtered: FilteredMealSuggestion[],
  allergies: string[],
  targetCount: number
): string {
  const blockedTerms = Array.from(new Set(filtered.flatMap((f) => f.matchedTerms))).join(", ");
  const rejectedTitles = filtered
    .map((f) => `"${f.title}"`)
    .slice(0, 5)
    .join(", ");
  const subHint = buildAllergySubstitutionHint(allergies);
  return [
    `Các món vừa đề xuất (${rejectedTitles}) đã bị từ chối vì chứa thành phần dị ứng: ${blockedTerms}.`,
    `Hãy đề xuất ${targetCount} món ăn HOÀN TOÀN KHÁC, tuyệt đối không chứa các thành phần này ở bất kỳ đâu (kể cả trong các bước nấu).`,
    subHint ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

function readCachedPayload(raw: unknown): CachedRecommendationPayload {
  if (Array.isArray(raw)) {
    return {
      suggestions: raw as VerifiedMealSuggestion[],
      filteredSuggestions: [],
      retriedForAllergy: false,
    };
  }
  const obj = raw as Partial<CachedRecommendationPayload> | null;
  return {
    suggestions: Array.isArray(obj?.suggestions) ? obj.suggestions : [],
    filteredSuggestions: Array.isArray(obj?.filteredSuggestions) ? obj.filteredSuggestions : [],
    retriedForAllergy: Boolean(obj?.retriedForAllergy),
  };
}

function buildPartialFilterNotice(
  filtered: FilteredMealSuggestion[],
  retriedForAllergy: boolean
): string | null {
  if (filtered.length === 0) return null;
  const termsSummary = summarizeFilteredAllergies(filtered);
  const termSuffix = termsSummary ? ` (${termsSummary})` : "";
  if (retriedForAllergy) {
    return `AI đã tự động điều chỉnh lại sau khi lượt đầu chứa thành phần dị ứng${termSuffix}. Bạn có thể mở mục “Món AI đã bị lọc bỏ” bên dưới để xem chi tiết.`;
  }
  return `Đã tự động ẩn ${filtered.length} món do có khả năng chứa thành phần dị ứng${termSuffix}. Các món bên dưới đã vượt qua bộ lọc an toàn.`;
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

  buildContextSummary(context: RecommendationContext): {
    normalizedAllergies: string[];
    excludedFridgeItems: ExcludedFridgeItem[];
    summary: RecommendationContextSummary;
  } {
    const normalizedAllergies = normalizeAllergies(context.allergies);
    const excludedFridgeItems: ExcludedFridgeItem[] = [];
    const expiringItemNames: string[] = [];
    let safeFridgeItems = 0;

    for (const item of context.fridgeItems) {
      const hit = findFridgeItemAllergy(item.itemName, normalizedAllergies);
      if (hit) {
        excludedFridgeItems.push({ itemName: item.itemName, allergy: hit });
        continue;
      }
      safeFridgeItems += 1;
      if (item.isExpiringSoon) expiringItemNames.push(item.itemName);
    }

    return {
      normalizedAllergies,
      excludedFridgeItems,
      summary: {
        totalFridgeItems: context.fridgeItems.length,
        safeFridgeItems,
        expiringItemNames: Array.from(new Set(expiringItemNames)),
        excludedFridgeItems,
        appliedAllergies: normalizedAllergies,
        recentMealsCount: context.recentMealTitles?.length ?? 0,
        favoritesCount: context.favoriteRecipeTitles?.length ?? 0,
      },
    };
  }

  buildContextHash(context: RecommendationContext): string {
    const normalizedAllergies = normalizeAllergies(context.allergies);
    const payload = {
      fridge: context.fridgeItems
        .map(
          (i) =>
            `${i.normalizedName}:${i.quantity}:${i.unitCode}:${i.expiryDate}:${i.storageLocation ?? ""}`
        )
        .sort(),
      servings: context.servings,
      maxPrepMinutes: context.maxPrepMinutes,
      maxSuggestions: clampMaxSuggestions(context.maxSuggestions),
      cuisinePreference: context.cuisinePreference,
      dietType: context.dietType ?? "balanced",
      prioritizeExpiring: context.prioritizeExpiring,
      allergies: [...normalizedAllergies].sort(),
      recentMeals: [...(context.recentMealTitles ?? [])].sort(),
      favorites: [...(context.favoriteRecipeTitles ?? [])].sort(),
      units: [...(context.availableUnitCodes ?? [])].sort(),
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
    const { normalizedAllergies, summary: contextSummary } = this.buildContextSummary(context);
    const maxSuggestions = clampMaxSuggestions(context.maxSuggestions);
    const normalizedContext: RecommendationContext = {
      ...context,
      maxSuggestions,
      allergies: normalizedAllergies,
    };
    const contextHash = this.buildContextHash(normalizedContext);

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
        const payload = readCachedPayload(cached.responsePayload);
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
          notice: buildPartialFilterNotice(
            payload.filteredSuggestions ?? [],
            Boolean(payload.retriedForAllergy)
          ),
          disclaimer: DISCLAIMER,
          suggestions: payload.suggestions,
          filteredSuggestions: payload.filteredSuggestions ?? [],
          retriedForAllergy: payload.retriedForAllergy,
          contextSummary,
        };
      }
    }

    // 2. Try selected provider (with 1 corrective retry if every dish violates allergy)
    const overallTimeoutMs = this.options.overallTimeoutMs ?? DEFAULT_OVERALL_TIMEOUT_MS;
    let lastErrorCode = "PROVIDER_NOT_CONFIGURED";
    let lastProvider: ProviderMetadata | null = null;
    let allFilteredFromAi: FilteredMealSuggestion[] = [];
    let retriedForAllergy = false;

    for (const strategy of this.strategies) {
      const provider = strategy.metadata;
      if (Date.now() - start >= overallTimeoutMs) {
        lastErrorCode = "PROVIDER_TIMEOUT";
        break;
      }
      lastProvider = provider;

      try {
        const firstRemainingMs = Math.max(1, overallTimeoutMs - (Date.now() - start));
        const firstRaw = await strategy.recommend(normalizedContext, {
          timeoutMs: firstRemainingMs,
        });
        const firstMatched = this.postProcessor.matchWithFridge(
          firstRaw,
          normalizedContext.fridgeItems,
          catalogIndex
        );
        let { safe, filtered } = this.postProcessor.partitionByAllergies(
          firstMatched,
          normalizedAllergies
        );
        allFilteredFromAi = filtered;

        if (safe.length === 0 && filtered.length > 0) {
          const retryRemainingMs = overallTimeoutMs - (Date.now() - start);
          if (retryRemainingMs >= RETRY_MIN_BUDGET_MS) {
            retriedForAllergy = true;
            const feedback = buildAllergyRetryFeedback(
              filtered,
              normalizedAllergies,
              Math.min(6, maxSuggestions + 1)
            );
            const retryRaw = await strategy.recommend(normalizedContext, {
              timeoutMs: retryRemainingMs,
              feedback,
            });
            const retryMatched = this.postProcessor.matchWithFridge(
              retryRaw,
              normalizedContext.fridgeItems,
              catalogIndex
            );
            const retryPartition = this.postProcessor.partitionByAllergies(
              retryMatched,
              normalizedAllergies
            );
            safe = retryPartition.safe;
            // Giữ danh sách các món đã bị loại (loại trùng theo tên) để người dùng xem lại minh bạch.
            const seenTitles = new Set(allFilteredFromAi.map((f) => f.title));
            for (const item of retryPartition.filtered) {
              if (!seenTitles.has(item.title)) {
                seenTitles.add(item.title);
                allFilteredFromAi.push(item);
              }
            }
          }
        }

        if (safe.length === 0) {
          throw new ProviderError(
            "ALL_FILTERED_BY_ALLERGY",
            "All AI suggestions were removed by allergy filter"
          );
        }

        const cappedSafe = rankAndCapSuggestions(
          safe,
          normalizedContext.prioritizeExpiring,
          maxSuggestions
        );
        const cachePayload: CachedRecommendationPayload = {
          suggestions: cappedSafe,
          filteredSuggestions: allFilteredFromAi,
          retriedForAllergy,
        };

        if (!this.options.disablePersistence) {
          await this.persistSuccess(context.householdId, contextHash, cachePayload, provider);
          await this.logCall(
            context.householdId,
            userId,
            "ai",
            Date.now() - start,
            true,
            null,
            provider
          );
        }

        return {
          source: "ai",
          provider: metadataToProviderInfo(provider),
          notice: buildPartialFilterNotice(allFilteredFromAi, retriedForAllergy),
          disclaimer: DISCLAIMER,
          suggestions: cappedSafe,
          filteredSuggestions: allFilteredFromAi,
          retriedForAllergy,
          contextSummary,
        };
      } catch (err) {
        lastErrorCode = getSafeErrorCode(err);
      }
    }

    // 3. Rule-based fallback (chỉ khi không nhận được phản hồi hợp lệ hoặc toàn bộ món AI vẫn dính dị ứng)
    const fallbackRaw = await this.fallbackStrategy.recommend(normalizedContext);
    const fallbackMatched = this.postProcessor.matchWithFridge(
      fallbackRaw,
      normalizedContext.fridgeItems,
      catalogIndex
    );
    const { safe: fallbackSafe } = this.postProcessor.partitionByAllergies(
      fallbackMatched,
      normalizedAllergies
    );

    if (!this.options.disablePersistence) {
      await this.logCall(
        context.householdId,
        userId,
        "fallback_rule_based",
        Date.now() - start,
        false,
        lastErrorCode,
        lastProvider
      );
    }

    const providerLabel = formatProviderName(lastProvider);
    const fallbackSuffix = " Hệ thống đang hiển thị gợi ý từ kho công thức sẵn có.";
    const blockedSummary = summarizeFilteredAllergies(allFilteredFromAi);
    const blockedDetail = blockedSummary ? ` (chứa: ${blockedSummary})` : "";
    const notice =
      lastErrorCode === "ALL_FILTERED_BY_ALLERGY"
        ? fallbackSafe.length > 0
          ? `${providerLabel} đã trả về các món bị bộ lọc dị ứng loại bỏ${blockedDetail}${retriedForAllergy ? " dù đã thử tạo lại" : ""}.${fallbackSuffix}`
          : `${providerLabel} đã trả về các món bị bộ lọc dị ứng loại bỏ${blockedDetail} và hiện chưa có công thức sẵn có phù hợp.`
        : lastErrorCode === "PROVIDER_TIMEOUT"
          ? `${providerLabel} phản hồi quá thời gian chờ.${fallbackSuffix}`
          : lastErrorCode === "PROVIDER_RATE_LIMIT"
            ? `${providerLabel} đang giới hạn tần suất hoặc hết hạn mức.${fallbackSuffix}`
            : lastErrorCode === "PROVIDER_AUTH"
              ? `API key của ${providerLabel} không hợp lệ hoặc không có quyền truy cập model.${fallbackSuffix}`
              : lastErrorCode === "PROVIDER_MODEL_NOT_FOUND"
                ? `Không tìm thấy model của ${providerLabel}. Hãy kiểm tra model ID.${fallbackSuffix}`
                : lastErrorCode === "PROVIDER_REGION_UNSUPPORTED"
                  ? `${providerLabel} không hỗ trợ khu vực địa lý của máy chủ. Hãy đổi region triển khai sang khu vực được nhà cung cấp hỗ trợ.${fallbackSuffix}`
                  : this.strategies.length === 0
                    ? "Chưa có nhà cung cấp AI khả dụng cho gia đình — hệ thống đang hiển thị gợi ý từ kho công thức sẵn có."
                    : `${providerLabel} tạm thời không khả dụng — hệ thống đang hiển thị gợi ý từ kho công thức sẵn có.`;

    return {
      source: "fallback_rule_based",
      provider: null,
      notice,
      disclaimer: DISCLAIMER,
      suggestions: rankAndCapSuggestions(
        fallbackSafe,
        normalizedContext.prioritizeExpiring,
        maxSuggestions
      ),
      filteredSuggestions: allFilteredFromAi,
      retriedForAllergy,
      contextSummary,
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
    payload: CachedRecommendationPayload,
    provider: ProviderMetadata
  ): Promise<void> {
    try {
      const expiresAt = new Date(Date.now() + CACHE_TTL_MINUTES * 60 * 1000);
      const values = {
        responsePayload: payload,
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
