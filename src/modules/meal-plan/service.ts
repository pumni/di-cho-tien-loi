import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  foodCategories,
  fridgeItems,
  ingredients,
  inventoryTransactions,
  mealPlanEntries,
  mealPlans,
  recipeIngredients,
  recipes,
  shoppingListItems,
  shoppingLists,
  units,
} from "@/db/schema";
import { pickFallbackCategory, resolveIngredientCategory } from "@/lib/catalog";
import { AppError } from "@/lib/errors";
import { unitConverter } from "@/lib/units";
import { formatDateISO, normalizeText } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";

export interface CookDeductionPreviewItem {
  fridgeItemId: string;
  itemName: string;
  expiryDate: string;
  deductQty: number;
  currentQty: number;
  unitCode: string;
  unitLabel: string;
}

export class MealPlanService {
  async getOrCreateWeeklyPlan(
    householdId: string,
    userId: string,
    startDate: string,
    endDate: string,
    periodType: "daily" | "weekly" = "weekly"
  ) {
    let [plan] = await db
      .select()
      .from(mealPlans)
      .where(
        and(
          eq(mealPlans.householdId, householdId),
          gte(mealPlans.endDate, startDate),
          lte(mealPlans.startDate, endDate)
        )
      )
      .limit(1);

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

    const entries = await db
      .select({
        id: mealPlanEntries.id,
        mealDate: mealPlanEntries.mealDate,
        mealSlot: mealPlanEntries.mealSlot,
        servings: mealPlanEntries.servings,
        isCooked: mealPlanEntries.isCooked,
        cookedAt: mealPlanEntries.cookedAt,
        recipeId: recipes.id,
        recipeTitle: recipes.title,
        prepMinutes: recipes.prepMinutes,
      })
      .from(mealPlanEntries)
      .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
      .where(eq(mealPlanEntries.mealPlanId, plan.id));

    return { ...plan, entries };
  }

  async computeMissingIngredients(planId: string, householdId: string) {
    const [plan] = await db
      .select()
      .from(mealPlans)
      .where(and(eq(mealPlans.id, planId), eq(mealPlans.householdId, householdId)))
      .limit(1);

    if (!plan) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy kế hoạch bữa ăn.");
    }

    const entries = await db
      .select({
        id: mealPlanEntries.id,
        recipeId: mealPlanEntries.recipeId,
        servings: mealPlanEntries.servings,
        recipeServings: recipes.servings,
      })
      .from(mealPlanEntries)
      .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
      .where(and(eq(mealPlanEntries.mealPlanId, planId), eq(mealPlanEntries.isCooked, false)));

    if (entries.length === 0) return [];

    const recipeIds = Array.from(new Set(entries.map((e) => e.recipeId)));
    const reqRows = await db
      .select({
        recipeId: recipeIngredients.recipeId,
        ingredientId: recipeIngredients.ingredientId,
        displayName: recipeIngredients.displayName,
        quantity: recipeIngredients.quantity,
        unitId: recipeIngredients.unitId,
        unitCode: units.code,
        unitLabel: units.label,
      })
      .from(recipeIngredients)
      .innerJoin(units, eq(recipeIngredients.unitId, units.id))
      .where(inArray(recipeIngredients.recipeId, recipeIds));

    const fridge = await fridgeService.listActive(householdId);

    const needed = new Map<
      string,
      {
        ingredientId: string | null;
        name: string;
        qty: number;
        unitId: string;
        unitCode: string;
        unitLabel: string;
      }
    >();

    for (const entry of entries) {
      const scale = entry.recipeServings > 0 ? entry.servings / entry.recipeServings : 1;
      const rIngs = reqRows.filter((r) => r.recipeId === entry.recipeId);
      for (const r of rIngs) {
        const key = `${normalizeText(r.displayName)}:${r.unitCode}`;
        const prev = needed.get(key);
        const addQty = Number(r.quantity) * scale;
        if (prev) {
          prev.qty += addQty;
        } else {
          needed.set(key, {
            ingredientId: r.ingredientId,
            name: r.displayName,
            qty: addQty,
            unitId: r.unitId,
            unitCode: r.unitCode,
            unitLabel: r.unitLabel,
          });
        }
      }
    }

    const missing: Array<{
      ingredientId: string | null;
      name: string;
      requiredQty: number;
      inFridgeQty: number;
      missingQty: number;
      unitId: string;
      unitCode: string;
      unitLabel: string;
    }> = [];

    for (const req of needed.values()) {
      const norm = normalizeText(req.name);
      const matches = fridge.filter((f) => {
        const fn = normalizeText(f.itemName);
        return fn === norm || fn.includes(norm) || norm.includes(fn);
      });

      let available = 0;
      for (const m of matches) {
        if (m.unitCode === req.unitCode) {
          available += Number(m.quantity);
        } else if (unitConverter.canConvert(m.unitCode, req.unitCode)) {
          available += unitConverter.convert(Number(m.quantity), m.unitCode, req.unitCode);
        }
      }

      if (available < req.qty - 0.0001) {
        missing.push({
          ingredientId: req.ingredientId,
          name: req.name,
          requiredQty: Number(req.qty.toFixed(2)),
          inFridgeQty: Number(available.toFixed(2)),
          missingQty: Number((req.qty - available).toFixed(2)),
          unitId: req.unitId,
          unitCode: req.unitCode,
          unitLabel: req.unitLabel,
        });
      }
    }

    return missing;
  }

  async generateShoppingListFromMissing(planId: string, householdId: string, userId: string) {
    const missing = await this.computeMissingIngredients(planId, householdId);
    if (missing.length === 0) {
      throw new AppError(400, "NO_MISSING_ITEMS", "Tủ lạnh đã đủ nguyên liệu cho thực đơn này.");
    }

    const [categories, catalogIngredients] = await Promise.all([
      db.select({ id: foodCategories.id, slug: foodCategories.slug }).from(foodCategories),
      db
        .select({
          id: ingredients.id,
          normalizedName: ingredients.normalizedName,
          categoryId: ingredients.categoryId,
          aliases: ingredients.aliases,
        })
        .from(ingredients),
    ]);
    const defaultCat = pickFallbackCategory(categories);
    if (!defaultCat) {
      throw new AppError(500, "MISSING_CATALOG", "Chưa có danh mục thực phẩm chuẩn.");
    }

    const today = formatDateISO(new Date());

    return db.transaction(async (tx) => {
      const [list] = await tx
        .insert(shoppingLists)
        .values({
          householdId,
          title: `Nguyên liệu thiếu thực đơn (${today})`,
          periodType: "weekly",
          targetDate: today,
          isShared: true,
          createdBy: userId,
        })
        .returning();

      await tx.insert(shoppingListItems).values(
        missing.map((m) => {
          const resolved = resolveIngredientCategory(
            m.name,
            m.ingredientId,
            catalogIngredients,
            defaultCat.id
          );
          return {
            listId: list.id,
            ingredientId: resolved.ingredientId,
            itemName: m.name,
            categoryId: resolved.categoryId,
            quantity: String(m.missingQty),
            unitId: m.unitId,
            isPurchased: false,
          };
        })
      );

      return { list, itemsAdded: missing.length };
    });
  }

  private planFifoDeductions<
    T extends {
      item: { id: string; itemName: string; expiryDate: string; quantity: string };
      unitCode: string;
      unitLabel: string;
    },
  >(
    rIngs: Array<{ displayName: string; quantity: string; unitCode: string }>,
    activeFridge: T[],
    scale: number
  ): CookDeductionPreviewItem[] {
    const remainingById = new Map<string, number>();
    for (const f of activeFridge) {
      remainingById.set(f.item.id, Number(f.item.quantity));
    }

    const planned = new Map<string, CookDeductionPreviewItem>();

    for (const req of rIngs) {
      const norm = normalizeText(req.displayName);
      let remainingNeeded = Number(req.quantity) * scale;
      if (remainingNeeded <= 0) continue;

      const matchingBatches = activeFridge.filter((f) => {
        const fn = normalizeText(f.item.itemName);
        return fn === norm || fn.includes(norm) || norm.includes(fn);
      });

      for (const batch of matchingBatches) {
        if (remainingNeeded <= 0.0001) break;
        const availableInBatch = remainingById.get(batch.item.id) ?? 0;
        if (availableInBatch <= 0.0001) continue;

        let needInBatchUnit = remainingNeeded;
        if (batch.unitCode !== req.unitCode) {
          if (unitConverter.canConvert(req.unitCode, batch.unitCode)) {
            needInBatchUnit = unitConverter.convert(remainingNeeded, req.unitCode, batch.unitCode);
          } else {
            continue;
          }
        }

        const deductInBatchUnit = Math.min(availableInBatch, needInBatchUnit);
        if (deductInBatchUnit <= 0.0001) continue;

        const roundedDeduct = Number(deductInBatchUnit.toFixed(3));
        remainingById.set(
          batch.item.id,
          Math.max(0, Number((availableInBatch - roundedDeduct).toFixed(3)))
        );

        if (batch.unitCode === req.unitCode) {
          remainingNeeded -= roundedDeduct;
        } else {
          remainingNeeded -= unitConverter.convert(roundedDeduct, batch.unitCode, req.unitCode);
        }

        const prev = planned.get(batch.item.id);
        if (prev) {
          prev.deductQty = Number((prev.deductQty + roundedDeduct).toFixed(3));
        } else {
          planned.set(batch.item.id, {
            fridgeItemId: batch.item.id,
            itemName: batch.item.itemName,
            expiryDate: batch.item.expiryDate,
            deductQty: roundedDeduct,
            currentQty: Number(batch.item.quantity),
            unitCode: batch.unitCode,
            unitLabel: batch.unitLabel,
          });
        }
      }
    }

    return Array.from(planned.values());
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

    const rIngs = await db
      .select({
        displayName: recipeIngredients.displayName,
        quantity: recipeIngredients.quantity,
        unitCode: units.code,
      })
      .from(recipeIngredients)
      .innerJoin(units, eq(recipeIngredients.unitId, units.id))
      .where(eq(recipeIngredients.recipeId, row.entry.recipeId));

    const activeFridge = await db
      .select({
        item: fridgeItems,
        unitCode: units.code,
        unitLabel: units.label,
      })
      .from(fridgeItems)
      .innerJoin(units, eq(fridgeItems.unitId, units.id))
      .where(and(eq(fridgeItems.householdId, householdId), eq(fridgeItems.status, "active")))
      .orderBy(asc(fridgeItems.expiryDate));

    const scale = row.recipeServings > 0 ? row.entry.servings / row.recipeServings : 1;
    const deductions = this.planFifoDeductions(rIngs, activeFridge, scale);

    return {
      entryId: row.entry.id,
      recipeTitle: row.recipeTitle,
      servings: row.entry.servings,
      isCooked: row.entry.isCooked,
      deductions,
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
        return { alreadyCooked: true, deductedCount: 0, deductions: [] };
      }

      const rIngs = await tx
        .select({
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitCode: units.code,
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

      const scale = row.recipeServings > 0 ? row.entry.servings / row.recipeServings : 1;
      const deductions = this.planFifoDeductions(rIngs, activeFridge, scale);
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

      return { alreadyCooked: false, deductedCount: deductions.length, deductions };
    });
  }
}

export const mealPlanService = new MealPlanService();
