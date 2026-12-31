import { z } from "zod";

export const rawMealSuggestionSchema = z.object({
  sourceRecipeId: z.string().optional(),
  title: z.string().min(2).max(160),
  description: z.string().min(2).max(500),
  prepMinutes: z.number().int().positive().max(300).default(30),
  servings: z.number().int().positive().max(20).default(2),
  ingredients: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        quantity: z.number().positive(),
        unitCode: z.string().min(1).max(20),
      })
    )
    .min(1),
  steps: z.array(z.string().min(2)).min(1),
  allergenTags: z.array(z.string()).optional().default([]),
});

export type RawMealSuggestion = z.infer<typeof rawMealSuggestionSchema>;

export interface FridgeContextItem {
  id: string;
  ingredientId?: string | null;
  itemName: string;
  normalizedName: string;
  quantity: number;
  unitCode: string;
  storageLocation?: "cooler" | "freezer" | "pantry";
  expiryDate: string;
  daysLeft: number;
  isExpiringSoon: boolean;
}

export interface ExcludedFridgeItem {
  itemName: string;
  allergy: string;
}

export interface RecommendationContext {
  householdId: string;
  fridgeItems: FridgeContextItem[];
  servings: number;
  maxPrepMinutes: number;
  maxSuggestions?: number;
  cuisinePreference: string;
  dietType?: string;
  prioritizeExpiring: boolean;
  allergies: string[];
  recentMealTitles?: string[];
  favoriteRecipeTitles?: string[];
  availableUnitCodes?: string[];
}

export interface RecommendationPromptParts {
  systemInstruction: string;
  userPrompt: string;
}

export interface RecommendationRequestOptions {
  /** Thời gian còn lại cho provider trong ngân sách tổng của facade. */
  timeoutMs?: number;
  /** Phản hồi ngắn từ lần kiểm tra dị ứng trước để AI tự điều chỉnh khi retry. */
  feedback?: string;
}

export interface AvailableIngredientMatch {
  name: string;
  required: string;
  requiredQty?: number;
  requiredUnitCode?: string;
  inFridge: string;
  isExpiringSoon: boolean;
  availabilityStatus?: "enough" | "partial" | "unit_mismatch";
}

export interface MissingIngredientItem {
  name: string;
  quantity: number;
  unitCode: string;
}

export interface VerifiedMealSuggestion {
  sourceRecipeId?: string;
  title: string;
  description: string;
  prepMinutes: number;
  servings: number;
  usesExpiringItems: string[];
  availableIngredients: AvailableIngredientMatch[];
  missingIngredients: MissingIngredientItem[];
  matchRatio: number;
  steps: string[];
  allergenTags: string[];
}

export interface FilteredMealSuggestion {
  title: string;
  description: string;
  matchedAllergies: string[];
  matchedTerms: string[];
  reason: string;
}

export interface RecommendationContextSummary {
  totalFridgeItems: number;
  safeFridgeItems: number;
  expiringItemNames: string[];
  excludedFridgeItems: ExcludedFridgeItem[];
  appliedAllergies: string[];
  recentMealsCount: number;
  favoritesCount: number;
}

export type AiProviderKind = "gemini" | "openai_compatible";
export type RecommendationSource = "ai" | "cache" | "fallback_rule_based";

export interface ProviderMetadata {
  kind: AiProviderKind;
  model: string;
  displayName: string;
  configId?: string | null;
  configVersion?: string | null;
}

/** Metadata được phép đưa ra API; không bao gồm ID cấu hình nội bộ hay vai trò triển khai. */
export interface ProviderInfo {
  kind: AiProviderKind;
  model: string;
  displayName: string;
}

export interface RecommendationResult {
  source: RecommendationSource;
  provider: ProviderInfo | null;
  notice: string | null;
  disclaimer: string;
  suggestions: VerifiedMealSuggestion[];
  filteredSuggestions: FilteredMealSuggestion[];
  retriedForAllergy?: boolean;
  contextSummary: RecommendationContextSummary;
}

/** Mọi nguồn sinh gợi ý thô (AI provider hoặc rule-based fallback). */
export interface RecommendationGenerator {
  recommend(
    context: RecommendationContext,
    options?: RecommendationRequestOptions
  ): Promise<RawMealSuggestion[]>;
}

export interface IRecommendationStrategy extends RecommendationGenerator {
  readonly metadata: ProviderMetadata;
}

export function isAiProviderKind(value: string): value is AiProviderKind {
  return value === "gemini" || value === "openai_compatible";
}
