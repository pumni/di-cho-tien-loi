import { and, desc, eq, gte, lte } from "drizzle-orm";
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
import { addDaysISO, formatDateISO, normalizeText } from "@/lib/utils";
import { resolveHouseholdStrategy } from "@/modules/ai-config/service";
import { fridgeService } from "@/modules/fridge/service";
import { findFridgeItemAllergy, normalizeAllergies } from "@/services/ai/allergies";
import type { FridgeContextItem } from "@/services/ai/types";

function toStorageLocation(value: string): FridgeContextItem["storageLocation"] {
  if (value === "freezer" || value === "pantry" || value === "cooler") return value;
  return undefined;
}

export async function loadRecommendationInputs(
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

export async function getAiContextPreview(householdId: string, userId: string) {
  const {
    personalAllergies,
    householdAllergies,
    usableFridge,
    recentMealTitles,
    favoriteRecipeTitles,
    strategy,
  } = await loadRecommendationInputs(householdId, userId, true);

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
            item.isExpiringSoon && findFridgeItemAllergy(item.itemName, combinedAllergies) === null
        )
        .map((item) => item.itemName)
    )
  );

  return {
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
  };
}
