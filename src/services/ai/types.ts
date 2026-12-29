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
  expiryDate: string;
  daysLeft: number;
  isExpiringSoon: boolean;
}

export interface RecommendationContext {
  householdId: string;
  fridgeItems: FridgeContextItem[];
  servings: number;
  maxPrepMinutes: number;
  cuisinePreference: string;
  dietType?: string;
  prioritizeExpiring: boolean;
  allergies: string[];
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

export type RecommendationSource = "gemini" | "cache" | "fallback_rule_based";

export interface RecommendationResult {
  source: RecommendationSource;
  notice: string | null;
  disclaimer: string;
  suggestions: VerifiedMealSuggestion[];
}

export interface IRecommendationStrategy {
  readonly name: Exclude<RecommendationSource, "cache">;
  recommend(context: RecommendationContext): Promise<RawMealSuggestion[]>;
}
