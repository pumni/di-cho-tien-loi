import { and, desc, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  favoriteRecipes,
  householdMembers,
  mealPlanEntries,
  mealPlans,
  recipes,
  units,
  userPreferences,
} from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";
import { loadCatalogIngredients } from "@/lib/ingredient-lookup";
import { checkRateLimit } from "@/lib/rate-limit";
import { loadUnitConverter } from "@/lib/unit-loader";
import { addDaysISO, formatDateISO, normalizeText } from "@/lib/utils";
import { resolveHouseholdStrategy } from "@/modules/ai-config/service";
import { fridgeService } from "@/modules/fridge/service";
import { findFridgeItemAllergy, normalizeAllergies } from "@/services/ai/allergies";
import { MealRecommendationFacade } from "@/services/ai/facade";
import { RecommendationPostProcessor } from "@/services/ai/post-processor";
import type { FridgeContextItem } from "@/services/ai/types";

const aiRequestSchema = z.object({
  servings: z.coerce.number().int().min(1).max(20).optional(),
  maxPrepMinutes: z.coerce.number().int().min(10).max(180).optional().default(45),
  maxSuggestions: z.coerce.number().int().min(1).max(6).optional().default(4),
  cuisinePreference: z.string().min(1).max(80).optional(),
  dietType: z.string().min(1).max(50).optional(),
  prioritizeExpiring: z.boolean().optional().default(true),
  includeHouseholdAllergies: z.boolean().optional().default(true),
  extraAllergies: z.array(z.string().min(1).max(60)).optional().default([]),
  forceRefresh: z.boolean().optional().default(false),
});

function toStorageLocation(value: string): FridgeContextItem["storageLocation"] {
  if (value === "freezer" || value === "pantry" || value === "cooler") return value;
  return undefined;
}

async function loadRecommendationInputs(
  householdId: string,
  userId: string,
  includeHouseholdAllergies: boolean
) {
  const today = formatDateISO(new Date());
  const fromDate = addDaysISO(today, -2);
  const toDate = addDaysISO(today, 1);

  const [
    [pref],
    householdAllergyRows,
    activeFridge,
    recentMealRows,
    favoriteRows,
    unitRows,
    strategy,
  ] = await Promise.all([
    db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1),
    includeHouseholdAllergies
      ? db
          .select({ allergies: userPreferences.allergies })
          .from(householdMembers)
          .innerJoin(userPreferences, eq(householdMembers.userId, userPreferences.userId))
          .where(eq(householdMembers.householdId, householdId))
      : Promise.resolve([]),
    fridgeService.listActive(householdId, { expiryState: "all" }),
    db
      .select({ title: recipes.title })
      .from(mealPlanEntries)
      .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
      .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
      .where(
        and(
          eq(mealPlans.householdId, householdId),
          gte(mealPlanEntries.mealDate, fromDate),
          lte(mealPlanEntries.mealDate, toDate)
        )
      )
      .limit(12),
    db
      .select({ title: recipes.title })
      .from(favoriteRecipes)
      .innerJoin(recipes, eq(favoriteRecipes.recipeId, recipes.id))
      .where(eq(favoriteRecipes.userId, userId))
      .orderBy(desc(favoriteRecipes.createdAt))
      .limit(5),
    db.select({ code: units.code }).from(units),
    resolveHouseholdStrategy(householdId),
  ]);

  const usableFridge: FridgeContextItem[] = activeFridge
    .filter((f) => f.daysLeft >= 0)
    .map((f) => ({
      id: f.id,
      ingredientId: f.ingredientId,
      itemName: f.itemName,
      normalizedName: normalizeText(f.itemName),
      quantity: Number(f.quantity),
      unitCode: f.unitCode,
      storageLocation: toStorageLocation(f.storageLocation),
      expiryDate: f.expiryDate,
      daysLeft: f.daysLeft,
      isExpiringSoon: f.daysLeft <= 3,
    }));

  // Chỉ lấy dị ứng và tên món (không gửi PII như email hay tên thành viên).
  const personalAllergies = normalizeAllergies(pref?.allergies ?? []);
  const householdAllergies = normalizeAllergies(
    householdAllergyRows.flatMap((row) => row.allergies ?? [])
  );
  const recentMealTitles = Array.from(new Set(recentMealRows.map((r) => r.title))).slice(0, 8);
  const favoriteRecipeTitles = Array.from(new Set(favoriteRows.map((r) => r.title))).slice(0, 5);
  const availableUnitCodes = unitRows.map((u) => u.code);

  return {
    pref,
    personalAllergies,
    householdAllergies,
    usableFridge,
    recentMealTitles,
    favoriteRecipeTitles,
    availableUnitCodes,
    strategy,
  };
}

export async function GET() {
  try {
    const auth = await requireHousehold();
    const {
      personalAllergies,
      householdAllergies,
      usableFridge,
      recentMealTitles,
      favoriteRecipeTitles,
      strategy,
    } = await loadRecommendationInputs(auth.householdId, auth.userId, true);

    const combinedAllergies = normalizeAllergies([...personalAllergies, ...householdAllergies]);
    const excludedFridgeItems = usableFridge
      .map((item) => {
        const hit = findFridgeItemAllergy(item.itemName, combinedAllergies);
        return hit ? { itemName: item.itemName, allergy: hit } : null;
      })
      .filter((item): item is { itemName: string; allergy: string } => item !== null);
    const expiringItemNames = Array.from(
      new Set(
        usableFridge
          .filter(
            (item) =>
              item.isExpiringSoon &&
              findFridgeItemAllergy(item.itemName, combinedAllergies) === null
          )
          .map((item) => item.itemName)
      )
    );

    return jsonOk({
      provider: strategy
        ? {
            kind: strategy.metadata.kind,
            model: strategy.metadata.model,
            displayName: strategy.metadata.displayName,
          }
        : null,
      personalAllergies,
      householdAllergies,
      totalFridgeItems: usableFridge.length,
      expiringItemNames,
      excludedFridgeItems,
      recentMealsCount: recentMealTitles.length,
      favoritesCount: favoriteRecipeTitles.length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    const limit = checkRateLimit(`ai:${auth.householdId}:${auth.userId}`, 20, 60_000);
    if (!limit.allowed) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Bạn đã gửi quá nhiều yêu cầu gợi ý AI. Vui lòng thử lại sau ${limit.retryAfterSeconds} giây.`
      );
    }
    const householdLimit = checkRateLimit(`ai:household:${auth.householdId}`, 20, 60_000);
    if (!householdLimit.allowed) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Gia đình đã gửi quá nhiều yêu cầu gợi ý AI. Vui lòng thử lại sau ${householdLimit.retryAfterSeconds} giây.`
      );
    }
    const body = aiRequestSchema.parse(await req.json().catch(() => ({})));

    const [inputs, { aliasIndex }, converter] = await Promise.all([
      loadRecommendationInputs(auth.householdId, auth.userId, body.includeHouseholdAllergies),
      loadCatalogIngredients(),
      loadUnitConverter(),
    ]);

    const allergies = normalizeAllergies([
      ...inputs.personalAllergies,
      ...inputs.householdAllergies,
      ...body.extraAllergies,
    ]);

    const facade = new MealRecommendationFacade(
      inputs.strategy,
      undefined,
      new RecommendationPostProcessor(converter)
    );
    const result = await facade.getRecommendations(
      {
        householdId: auth.householdId,
        fridgeItems: inputs.usableFridge,
        servings: body.servings ?? inputs.pref?.defaultServings ?? 2,
        maxPrepMinutes: body.maxPrepMinutes,
        maxSuggestions: body.maxSuggestions,
        cuisinePreference:
          body.cuisinePreference ?? inputs.pref?.favoriteCuisines?.[0] ?? "Việt Nam",
        dietType: body.dietType ?? inputs.pref?.dietType ?? "balanced",
        prioritizeExpiring: body.prioritizeExpiring,
        allergies,
        recentMealTitles: inputs.recentMealTitles,
        favoriteRecipeTitles: inputs.favoriteRecipeTitles,
        availableUnitCodes: inputs.availableUnitCodes,
      },
      auth.userId,
      body.forceRefresh,
      aliasIndex
    );

    return jsonOk({ ...result, appliedAllergies: allergies });
  } catch (err) {
    return handleApiError(err);
  }
}
