import { and, asc, desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import {
  favoriteRecipes,
  fridgeItems,
  householdMembers,
  inventoryTransactions,
  recipeIngredients,
  recipes,
  units,
  userPreferences,
  users,
} from "@/db/schema";
import type { AuthContext } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { loadCatalogIngredients } from "@/lib/ingredient-lookup";
import { ingredientsMatch } from "@/lib/ingredient-matcher";
import { loadUnitConverter } from "@/lib/unit-loader";
import { daysUntil } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";
import { planFifoDeductionsFromPool } from "@/modules/meal-plan/calculator";
import { findAllergyConflicts } from "@/services/ai/allergies";

export interface RecipeIngredientFridgeStatus {
  ingredientId: string | null;
  displayName: string;
  requiredQty: number;
  unitId: string;
  unitCode: string;
  unitLabel: string;
  isOptional: boolean;
  inFridgeQty: number;
  inFridgeSummary: string | null;
  missingQty: number;
  isExpiringSoon: boolean;
  status: "enough" | "partial" | "unit_mismatch" | "missing";
}

async function assertRecipeAccess(recipeId: string, userId: string, role: string) {
  const [recipe] = await db.select().from(recipes).where(eq(recipes.id, recipeId)).limit(1);
  if (!recipe) {
    throw new AppError(404, "NOT_FOUND", "Không tìm thấy công thức nấu ăn.");
  }
  if (!recipe.isApproved && recipe.createdBy !== userId && role !== "admin") {
    throw new AppError(403, "FORBIDDEN", "Bạn không có quyền truy cập công thức này.");
  }
  return recipe;
}

export class RecipeService {
  async listForUser(
    auth: AuthContext,
    filters: { q?: string; favoritesOnly?: boolean; popularOnly?: boolean } = {}
  ) {
    const q = filters.q?.trim().toLowerCase() ?? "";
    const favoritesOnly = Boolean(filters.favoritesOnly);
    const popularOnly = Boolean(filters.popularOnly);

    const recipesQuery =
      auth.role === "admin"
        ? db
            .select({
              id: recipes.id,
              title: recipes.title,
              description: recipes.description,
              instructions: recipes.instructions,
              prepMinutes: recipes.prepMinutes,
              servings: recipes.servings,
              cuisineTags: recipes.cuisineTags,
              allergenTags: recipes.allergenTags,
              isSystem: recipes.isSystem,
              isApproved: recipes.isApproved,
              createdBy: recipes.createdBy,
              creatorName: users.fullName,
              creatorEmail: users.email,
              cookCount: recipes.cookCount,
              createdAt: recipes.createdAt,
            })
            .from(recipes)
            .leftJoin(users, eq(recipes.createdBy, users.id))
            .orderBy(desc(recipes.cookCount))
        : db
            .select({
              id: recipes.id,
              title: recipes.title,
              description: recipes.description,
              instructions: recipes.instructions,
              prepMinutes: recipes.prepMinutes,
              servings: recipes.servings,
              cuisineTags: recipes.cuisineTags,
              allergenTags: recipes.allergenTags,
              isSystem: recipes.isSystem,
              isApproved: recipes.isApproved,
              createdBy: recipes.createdBy,
              creatorName: users.fullName,
              creatorEmail: users.email,
              cookCount: recipes.cookCount,
              createdAt: recipes.createdAt,
            })
            .from(recipes)
            .leftJoin(users, eq(recipes.createdBy, users.id))
            .where(or(eq(recipes.isApproved, true), eq(recipes.createdBy, auth.userId)))
            .orderBy(desc(recipes.cookCount));

    const [allRecipes, allIngs, favs, fridge, { aliasIndex }] = await Promise.all([
      recipesQuery,
      db
        .select({
          recipeId: recipeIngredients.recipeId,
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitId: recipeIngredients.unitId,
          unitCode: units.code,
          unitLabel: units.label,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id)),
      db
        .select({ recipeId: favoriteRecipes.recipeId })
        .from(favoriteRecipes)
        .where(eq(favoriteRecipes.userId, auth.userId)),
      auth.householdId ? fridgeService.listActive(auth.householdId) : Promise.resolve([]),
      loadCatalogIngredients(),
    ]);

    const usableFridge = fridge.filter((f) => f.daysLeft >= 0);
    const favSet = new Set(favs.map((f) => f.recipeId));
    const popularIds = new Set(
      [...allRecipes]
        .filter((r) => r.cookCount > 0)
        .sort((a, b) => b.cookCount - a.cookCount)
        .slice(0, 3)
        .map((r) => r.id)
    );

    return allRecipes
      .map((r) => {
        const ings = allIngs.filter((i) => i.recipeId === r.id);
        const requiredIngs = ings.filter((i) => !i.isOptional);
        const scoreIngs = requiredIngs.length > 0 ? requiredIngs : ings;
        const matchedCount = scoreIngs.filter((i) =>
          usableFridge.some((f) =>
            ingredientsMatch(
              { ingredientId: i.ingredientId, name: i.displayName },
              { ingredientId: f.ingredientId, name: f.itemName },
              aliasIndex
            )
          )
        ).length;

        return {
          ...r,
          ingredients: ings,
          isFavorite: favSet.has(r.id),
          isPopular: popularIds.has(r.id),
          matchedCount,
          matchRatio:
            scoreIngs.length > 0 ? Number((matchedCount / scoreIngs.length).toFixed(2)) : 0,
        };
      })
      .filter((r) => {
        if (favoritesOnly && !r.isFavorite) return false;
        if (popularOnly && !r.isPopular) return false;
        if (q) {
          const inTitle = r.title.toLowerCase().includes(q);
          const inIng = r.ingredients.some((i) => i.displayName.toLowerCase().includes(q));
          if (!inTitle && !inIng) return false;
        }
        return true;
      });
  }

  async checkWithFridge(
    recipeId: string,
    householdId: string,
    userId: string,
    role: string,
    requestedServings?: number
  ) {
    const recipe = await assertRecipeAccess(recipeId, userId, role);
    const servings =
      requestedServings && requestedServings > 0 ? requestedServings : recipe.servings;
    const scale = recipe.servings > 0 ? servings / recipe.servings : 1;

    const [rIngs, activeFridge, { aliasIndex }, converter, allergyRows] = await Promise.all([
      db
        .select({
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitId: recipeIngredients.unitId,
          unitCode: units.code,
          unitLabel: units.label,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id))
        .where(eq(recipeIngredients.recipeId, recipeId)),
      fridgeService.listActive(householdId),
      loadCatalogIngredients(),
      loadUnitConverter(),
      db
        .select({ allergies: userPreferences.allergies })
        .from(householdMembers)
        .innerJoin(userPreferences, eq(householdMembers.userId, userPreferences.userId))
        .where(eq(householdMembers.householdId, householdId)),
    ]);

    const usableFridge = activeFridge.filter((f) => f.daysLeft >= 0);
    const expiredFridge = activeFridge.filter((f) => f.daysLeft < 0);

    const ingredientsStatus: RecipeIngredientFridgeStatus[] = rIngs.map((req) => {
      const requiredQty = Number((Number(req.quantity) * scale).toFixed(2));
      const matches = usableFridge.filter((f) =>
        ingredientsMatch(
          { ingredientId: req.ingredientId, name: req.displayName },
          { ingredientId: f.ingredientId, name: f.itemName },
          aliasIndex
        )
      );

      if (matches.length === 0) {
        return {
          ingredientId: req.ingredientId,
          displayName: req.displayName,
          requiredQty,
          unitId: req.unitId,
          unitCode: req.unitCode,
          unitLabel: req.unitLabel,
          isOptional: req.isOptional,
          inFridgeQty: 0,
          inFridgeSummary: null,
          missingQty: requiredQty,
          isExpiringSoon: false,
          status: "missing" as const,
        };
      }

      let totalInReqUnit = 0;
      let comparable = true;
      let isExpiringSoon = false;
      const unitTotals = new Map<string, number>();

      for (const m of matches) {
        const qty = Number(m.quantity);
        unitTotals.set(m.unitLabel, (unitTotals.get(m.unitLabel) ?? 0) + qty);
        if (m.daysLeft <= 3) isExpiringSoon = true;

        if (m.unitCode === req.unitCode) {
          totalInReqUnit += qty;
        } else if (converter.canConvert(m.unitCode, req.unitCode)) {
          totalInReqUnit += converter.convert(qty, m.unitCode, req.unitCode);
        } else {
          comparable = false;
        }
      }

      const inFridgeSummary = Array.from(unitTotals.entries())
        .map(([label, qty]) => `${Number(qty.toFixed(2))} ${label}`)
        .join(" + ");

      if (!comparable) {
        return {
          ingredientId: req.ingredientId,
          displayName: req.displayName,
          requiredQty,
          unitId: req.unitId,
          unitCode: req.unitCode,
          unitLabel: req.unitLabel,
          isOptional: req.isOptional,
          inFridgeQty: 0,
          inFridgeSummary,
          missingQty: 0,
          isExpiringSoon,
          status: "unit_mismatch" as const,
        };
      }

      if (totalInReqUnit >= requiredQty - 0.0001) {
        return {
          ingredientId: req.ingredientId,
          displayName: req.displayName,
          requiredQty,
          unitId: req.unitId,
          unitCode: req.unitCode,
          unitLabel: req.unitLabel,
          isOptional: req.isOptional,
          inFridgeQty: Number(totalInReqUnit.toFixed(2)),
          inFridgeSummary,
          missingQty: 0,
          isExpiringSoon,
          status: "enough" as const,
        };
      }

      return {
        ingredientId: req.ingredientId,
        displayName: req.displayName,
        requiredQty,
        unitId: req.unitId,
        unitCode: req.unitCode,
        unitLabel: req.unitLabel,
        isOptional: req.isOptional,
        inFridgeQty: Number(totalInReqUnit.toFixed(2)),
        inFridgeSummary,
        missingQty: Number((requiredQty - totalInReqUnit).toFixed(2)),
        isExpiringSoon,
        status: "partial" as const,
      };
    });

    const expiredWarnings = expiredFridge
      .filter((ef) =>
        rIngs.some(
          (req) =>
            !req.isOptional &&
            ingredientsMatch(
              { ingredientId: req.ingredientId, name: req.displayName },
              { ingredientId: ef.ingredientId, name: ef.itemName },
              aliasIndex
            )
        )
      )
      .map((ef) => ({
        fridgeItemId: ef.id,
        itemName: ef.itemName,
        expiryDate: ef.expiryDate,
        daysExpired: Math.abs(daysUntil(ef.expiryDate)),
        quantity: Number(ef.quantity),
        unitLabel: ef.unitLabel,
      }));

    const householdAllergies = Array.from(
      new Set(allergyRows.flatMap((row) => row.allergies ?? []))
    );
    const allergyConflicts = findAllergyConflicts(
      {
        title: recipe.title,
        description: recipe.description,
        allergenTags: recipe.allergenTags ?? [],
        ingredients: rIngs.map((i) => i.displayName),
        steps: recipe.instructions.split(/\n+/),
      },
      householdAllergies
    ).map((c) => c.allergy);

    return {
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      servings,
      baseServings: recipe.servings,
      ingredients: ingredientsStatus,
      missingItems: ingredientsStatus.filter(
        (i) => !i.isOptional && (i.status === "missing" || i.status === "partial")
      ),
      expiredWarnings,
      allergyConflicts,
    };
  }

  async previewCook(
    recipeId: string,
    householdId: string,
    userId: string,
    role: string,
    requestedServings?: number
  ) {
    const recipe = await assertRecipeAccess(recipeId, userId, role);
    const servings =
      requestedServings && requestedServings > 0 ? requestedServings : recipe.servings;
    const scale = recipe.servings > 0 ? servings / recipe.servings : 1;

    const [rIngs, activeFridge, { aliasIndex }, converter] = await Promise.all([
      db
        .select({
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitCode: units.code,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id))
        .where(eq(recipeIngredients.recipeId, recipeId)),
      db
        .select({
          item: fridgeItems,
          unitCode: units.code,
          unitLabel: units.label,
        })
        .from(fridgeItems)
        .innerJoin(units, eq(fridgeItems.unitId, units.id))
        .where(and(eq(fridgeItems.householdId, householdId), eq(fridgeItems.status, "active")))
        .orderBy(asc(fridgeItems.expiryDate)),
      loadCatalogIngredients(),
      loadUnitConverter(),
    ]);

    const { deductions, expiredWarnings } = planFifoDeductionsFromPool({
      recipeIngredients: rIngs,
      fridgeItems: activeFridge.map((f) => ({
        id: f.item.id,
        ingredientId: f.item.ingredientId,
        itemName: f.item.itemName,
        quantity: f.item.quantity,
        unitCode: f.unitCode,
        unitLabel: f.unitLabel,
        expiryDate: f.item.expiryDate,
      })),
      scale,
      catalogIndex: aliasIndex,
      converter,
    });

    return {
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      servings,
      deductions,
      expiredWarnings,
    };
  }

  async cookNow(
    recipeId: string,
    householdId: string,
    actorId: string,
    role: string,
    requestedServings?: number
  ) {
    const recipe = await assertRecipeAccess(recipeId, actorId, role);
    const servings =
      requestedServings && requestedServings > 0 ? requestedServings : recipe.servings;
    const scale = recipe.servings > 0 ? servings / recipe.servings : 1;

    return db.transaction(async (tx) => {
      const rIngs = await tx
        .select({
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitCode: units.code,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id))
        .where(eq(recipeIngredients.recipeId, recipeId));
      const activeFridge = await tx
        .select({
          item: fridgeItems,
          unitCode: units.code,
          unitLabel: units.label,
        })
        .from(fridgeItems)
        .innerJoin(units, eq(fridgeItems.unitId, units.id))
        .where(and(eq(fridgeItems.householdId, householdId), eq(fridgeItems.status, "active")))
        .orderBy(asc(fridgeItems.expiryDate))
        .for("update", { of: fridgeItems });
      const { aliasIndex } = await loadCatalogIngredients(tx);
      const converter = await loadUnitConverter(tx);

      const { deductions, expiredWarnings } = planFifoDeductionsFromPool({
        recipeIngredients: rIngs,
        fridgeItems: activeFridge.map((f) => ({
          id: f.item.id,
          ingredientId: f.item.ingredientId,
          itemName: f.item.itemName,
          quantity: f.item.quantity,
          unitCode: f.unitCode,
          unitLabel: f.unitLabel,
          expiryDate: f.item.expiryDate,
        })),
        scale,
        catalogIndex: aliasIndex,
        converter,
      });

      const batchMap = new Map(activeFridge.map((f) => [f.item.id, f.item]));

      for (const d of deductions) {
        const item = batchMap.get(d.fridgeItemId);
        if (!item) continue;

        const currentQty = Number(item.quantity);
        const actualDeduct = Math.min(currentQty, d.deductQty);
        if (actualDeduct <= 0) continue;

        const newQty = Math.max(0, Number((currentQty - actualDeduct).toFixed(3)));
        await tx
          .update(fridgeItems)
          .set({
            quantity: String(newQty),
            status: newQty === 0 ? "consumed" : "active",
          })
          .where(eq(fridgeItems.id, item.id));

        await tx.insert(inventoryTransactions).values({
          householdId,
          fridgeItemId: item.id,
          ingredientId: item.ingredientId,
          categoryId: item.categoryId,
          itemName: item.itemName,
          txType: "consume",
          quantityDelta: String(actualDeduct),
          unitId: item.unitId,
          actorId,
          reason: `Nấu ngay: ${recipe.title}`,
        });
      }

      const [updatedRecipe] = await tx
        .update(recipes)
        .set({ cookCount: recipe.cookCount + 1 })
        .where(eq(recipes.id, recipeId))
        .returning({ cookCount: recipes.cookCount });

      return {
        recipeId,
        recipeTitle: recipe.title,
        servings,
        deductedCount: deductions.length,
        deductions,
        expiredWarnings,
        cookCount: updatedRecipe?.cookCount ?? recipe.cookCount + 1,
      };
    });
  }
}

export const recipeService = new RecipeService();
