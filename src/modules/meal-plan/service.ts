import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  fridgeItems,
  inventoryTransactions,
  mealPlanEntries,
  mealPlans,
  recipeIngredients,
  recipes,
  units,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { loadCatalogIngredients } from "@/lib/ingredient-lookup";
import { ingredientsMatch } from "@/lib/ingredient-matcher";
import { loadUnitConverter } from "@/lib/unit-loader";
import { formatDateISO, formatDateVN } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";
import {
  type CookDeductionItem,
  computeMissingIngredientsFromPool,
  type ExpiredMatchWarning,
  planFifoDeductionsFromPool,
} from "@/modules/meal-plan/calculator";
import { shoppingService } from "@/modules/shopping/service";

export type CookDeductionPreviewItem = CookDeductionItem;
export type { ExpiredMatchWarning };

export interface MealDateRange {
  startDate?: string;
  endDate?: string;
}

export class MealPlanService {
  async getOrCreateWeeklyPlan(
    householdId: string,
    userId: string,
    startDate: string,
    endDate: string,
    periodType: "daily" | "weekly" = "weekly"
  ) {
    // Prefer an exact or covering plan for the requested start date to avoid duplicate overlaps
    let [plan] = await db
      .select()
      .from(mealPlans)
      .where(
        and(
          eq(mealPlans.householdId, householdId),
          lte(mealPlans.startDate, startDate),
          gte(mealPlans.endDate, startDate)
        )
      )
      .orderBy(asc(mealPlans.startDate))
      .limit(1);

    if (!plan) {
      [plan] = await db
        .select()
        .from(mealPlans)
        .where(
          and(
            eq(mealPlans.householdId, householdId),
            gte(mealPlans.endDate, startDate),
            lte(mealPlans.startDate, endDate)
          )
        )
        .orderBy(asc(mealPlans.startDate))
        .limit(1);
    }

    if (!plan) {
      [plan] = await db
        .insert(mealPlans)
        .values({
          householdId,
          periodType,
          startDate,
          endDate,
          createdBy: userId,
        })
        .returning();
    }

    // Fetch entries across [startDate, endDate] for the whole household so no entry hides behind overlapping plans
    const rawEntries = await db
      .select({
        id: mealPlanEntries.id,
        mealDate: mealPlanEntries.mealDate,
        mealSlot: mealPlanEntries.mealSlot,
        servings: mealPlanEntries.servings,
        isCooked: mealPlanEntries.isCooked,
        cookedAt: mealPlanEntries.cookedAt,
        recipeId: recipes.id,
        recipeTitle: recipes.title,
        recipeServings: recipes.servings,
        prepMinutes: recipes.prepMinutes,
      })
      .from(mealPlanEntries)
      .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
      .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
      .where(
        and(
          eq(mealPlans.householdId, householdId),
          gte(mealPlanEntries.mealDate, startDate),
          lte(mealPlanEntries.mealDate, endDate)
        )
      )
      .orderBy(asc(mealPlanEntries.mealDate));

    if (rawEntries.length === 0) {
      return { ...plan, startDate, endDate, entries: [] };
    }

    const recipeIds = Array.from(new Set(rawEntries.map((e) => e.recipeId)));
    const [reqRows, fridge, { aliasIndex }, converter] = await Promise.all([
      db
        .select({
          recipeId: recipeIngredients.recipeId,
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitId: recipeIngredients.unitId,
          unitCode: units.code,
          unitLabel: units.label,
          unitDimension: units.dimension,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id))
        .where(inArray(recipeIngredients.recipeId, recipeIds)),
      fridgeService.listActive(householdId),
      loadCatalogIngredients(),
      loadUnitConverter(),
    ]);

    const usableFridge = fridge.filter((f) => f.daysLeft >= 0);

    const entries = rawEntries.map((entry) => {
      const { recipeServings, ...rest } = entry;
      if (entry.isCooked) {
        return { ...rest, missingCount: 0, hasExpiring: false };
      }
      const rIngs = reqRows.filter((r) => r.recipeId === entry.recipeId && !r.isOptional);
      const missingForEntry = computeMissingIngredientsFromPool({
        entries: [{ recipeId: entry.recipeId, servings: entry.servings, recipeServings }],
        recipeIngredients: rIngs,
        fridgeItems: usableFridge,
        catalogIndex: aliasIndex,
        converter,
      });
      const hasExpiring = rIngs.some((req) =>
        usableFridge.some(
          (f) =>
            f.daysLeft <= 3 &&
            ingredientsMatch(
              { ingredientId: req.ingredientId, name: req.displayName },
              { ingredientId: f.ingredientId, name: f.itemName },
              aliasIndex
            )
        )
      );
      return { ...rest, missingCount: missingForEntry.length, hasExpiring };
    });

    return { ...plan, startDate, endDate, entries };
  }

  async computeMissingIngredients(planId: string, householdId: string, range?: MealDateRange) {
    const [plan] = await db
      .select()
      .from(mealPlans)
      .where(and(eq(mealPlans.id, planId), eq(mealPlans.householdId, householdId)))
      .limit(1);

    if (!plan) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy kế hoạch bữa ăn.");
    }

    const useRange = Boolean(range?.startDate && range?.endDate);
    const entries = await db
      .select({
        id: mealPlanEntries.id,
        recipeId: mealPlanEntries.recipeId,
        servings: mealPlanEntries.servings,
        recipeServings: recipes.servings,
      })
      .from(mealPlanEntries)
      .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
      .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
      .where(
        useRange
          ? and(
              eq(mealPlans.householdId, householdId),
              gte(mealPlanEntries.mealDate, range!.startDate!),
              lte(mealPlanEntries.mealDate, range!.endDate!),
              eq(mealPlanEntries.isCooked, false)
            )
          : and(eq(mealPlanEntries.mealPlanId, planId), eq(mealPlanEntries.isCooked, false))
      );

    if (entries.length === 0) return [];

    const recipeIds = Array.from(new Set(entries.map((e) => e.recipeId)));
    const [reqRows, fridge, { aliasIndex }, converter] = await Promise.all([
      db
        .select({
          recipeId: recipeIngredients.recipeId,
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitId: recipeIngredients.unitId,
          unitCode: units.code,
          unitLabel: units.label,
          unitDimension: units.dimension,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id))
        .where(inArray(recipeIngredients.recipeId, recipeIds)),
      fridgeService.listActive(householdId),
      loadCatalogIngredients(),
      loadUnitConverter(),
    ]);

    return computeMissingIngredientsFromPool({
      entries,
      recipeIngredients: reqRows,
      fridgeItems: fridge,
      catalogIndex: aliasIndex,
      converter,
    });
  }

  async generateShoppingListFromMissing(
    planId: string,
    householdId: string,
    userId: string,
    options: MealDateRange & { targetListId?: string | null } = {}
  ) {
    const missing = await this.computeMissingIngredients(planId, householdId, options);
    if (missing.length === 0) {
      throw new AppError(400, "NO_MISSING_ITEMS", "Tủ lạnh đã đủ nguyên liệu cho thực đơn này.");
    }

    const today = formatDateISO(new Date());
    const isDaily = Boolean(
      options.startDate && options.endDate && options.startDate === options.endDate
    );
    const title = isDaily
      ? `Nguyên liệu thiếu ngày ${formatDateVN(options.startDate!)}`
      : options.startDate && options.endDate
        ? `Nguyên liệu thiếu thực đơn (${formatDateVN(options.startDate).slice(0, 5)}–${formatDateVN(options.endDate).slice(0, 5)})`
        : `Nguyên liệu thiếu thực đơn (${today})`;

    return shoppingService.addMissingItemsToList({
      householdId,
      userId,
      targetListId: options.targetListId,
      newListTitle: title,
      periodType: isDaily ? "daily" : "weekly",
      items: missing.map((m) => ({
        ingredientId: m.ingredientId,
        itemName: m.name,
        quantity: m.missingQty,
        unitId: m.unitId,
        unitCode: m.unitCode,
      })),
    });
  }

  async previewCookDeductions(entryId: string, householdId: string) {
    const [row] = await db
      .select({
        entry: mealPlanEntries,
        planHouseholdId: mealPlans.householdId,
        recipeTitle: recipes.title,
        recipeServings: recipes.servings,
      })
      .from(mealPlanEntries)
      .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
      .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
      .where(eq(mealPlanEntries.id, entryId))
      .limit(1);

    if (!row || row.planHouseholdId !== householdId) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy bữa ăn trong thực đơn.");
    }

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
        .where(eq(recipeIngredients.recipeId, row.entry.recipeId)),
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

    const scale = row.recipeServings > 0 ? row.entry.servings / row.recipeServings : 1;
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
      entryId: row.entry.id,
      recipeTitle: row.recipeTitle,
      servings: row.entry.servings,
      isCooked: row.entry.isCooked,
      deductions,
      expiredWarnings,
    };
  }

  async markEntryCooked(entryId: string, householdId: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          entry: mealPlanEntries,
          planHouseholdId: mealPlans.householdId,
          recipeTitle: recipes.title,
          recipeServings: recipes.servings,
          cookCount: recipes.cookCount,
        })
        .from(mealPlanEntries)
        .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
        .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
        .where(eq(mealPlanEntries.id, entryId))
        .limit(1);

      if (!row || row.planHouseholdId !== householdId) {
        throw new AppError(404, "NOT_FOUND", "Không tìm thấy bữa ăn trong thực đơn.");
      }

      if (row.entry.isCooked) {
        return { alreadyCooked: true, deductedCount: 0, deductions: [], expiredWarnings: [] };
      }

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
        .where(eq(recipeIngredients.recipeId, row.entry.recipeId));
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

      const scale = row.recipeServings > 0 ? row.entry.servings / row.recipeServings : 1;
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
          reason: `Nấu món: ${row.recipeTitle}`,
        });
      }

      await tx
        .update(mealPlanEntries)
        .set({ isCooked: true, cookedAt: new Date() })
        .where(eq(mealPlanEntries.id, entryId));

      await tx
        .update(recipes)
        .set({ cookCount: row.cookCount + 1 })
        .where(eq(recipes.id, row.entry.recipeId));

      return {
        alreadyCooked: false,
        deductedCount: deductions.length,
        deductions,
        expiredWarnings,
      };
    });
  }
}

export const mealPlanService = new MealPlanService();
