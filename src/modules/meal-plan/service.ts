import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  foodCategories,
  fridgeItems,
  inventoryTransactions,
  mealPlanEntries,
  mealPlans,
  recipeIngredients,
  recipes,
  shoppingListItems,
  shoppingLists,
  units,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { unitConverter } from "@/lib/units";
import { formatDateISO, normalizeText } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";

export class MealPlanService {
  async getOrCreateWeeklyPlan(
    householdId: string,
    userId: string,
    startDate: string,
    endDate: string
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
          periodType: "weekly",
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
      .select()
      .from(mealPlanEntries)
      .where(
        and(
          eq(mealPlanEntries.mealPlanId, planId),
          eq(mealPlanEntries.isCooked, false)
        )
      );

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
      const rIngs = reqRows.filter((r) => r.recipeId === entry.recipeId);
      for (const r of rIngs) {
        const key = `${normalizeText(r.displayName)}:${r.unitCode}`;
        const prev = needed.get(key);
        const addQty = Number(r.quantity);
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
          available += unitConverter.convert(
            Number(m.quantity),
            m.unitCode,
            req.unitCode
          );
        }
      }

      if (available < req.qty) {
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

  async generateShoppingListFromMissing(
    planId: string,
    householdId: string,
    userId: string
  ) {
    const missing = await this.computeMissingIngredients(planId, householdId);
    if (missing.length === 0) {
      throw new AppError(
        400,
        "NO_MISSING_ITEMS",
        "Tủ lạnh đã đủ nguyên liệu cho thực đơn này."
      );
    }

    const [defaultCat] = await db.select().from(foodCategories).limit(1);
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
        missing.map((m) => ({
          listId: list.id,
          ingredientId: m.ingredientId,
          itemName: m.name,
          categoryId: defaultCat.id,
          quantity: String(m.missingQty),
          unitId: m.unitId,
          isPurchased: false,
        }))
      );

      return { list, itemsAdded: missing.length };
    });
  }

  async markEntryCooked(entryId: string, householdId: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          entry: mealPlanEntries,
          planHouseholdId: mealPlans.householdId,
          recipeTitle: recipes.title,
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
        return { alreadyCooked: true, deductedCount: 0 };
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
        })
        .from(fridgeItems)
        .innerJoin(units, eq(fridgeItems.unitId, units.id))
        .where(
          and(
            eq(fridgeItems.householdId, householdId),
            eq(fridgeItems.status, "active")
          )
        );

      let deductedCount = 0;

      for (const req of rIngs) {
        const norm = normalizeText(req.displayName);
        const match = activeFridge.find((f) => {
          const fn = normalizeText(f.item.itemName);
          return fn === norm || fn.includes(norm) || norm.includes(fn);
        });
        if (!match) continue;

        let deduct = Number(req.quantity);
        if (match.unitCode !== req.unitCode) {
          if (unitConverter.canConvert(req.unitCode, match.unitCode)) {
            deduct = unitConverter.convert(deduct, req.unitCode, match.unitCode);
          } else {
            continue;
          }
        }

        const currentQty = Number(match.item.quantity);
        const actualDeduct = Math.min(currentQty, deduct);
        if (actualDeduct <= 0) continue;

        const newQty = Number((currentQty - actualDeduct).toFixed(3));
        await tx
          .update(fridgeItems)
          .set({
            quantity: String(newQty),
            status: newQty === 0 ? "consumed" : "active",
          })
          .where(eq(fridgeItems.id, match.item.id));

        await tx.insert(inventoryTransactions).values({
          householdId,
          fridgeItemId: match.item.id,
          ingredientId: match.item.ingredientId,
          categoryId: match.item.categoryId,
          itemName: match.item.itemName,
          txType: "consume",
          quantityDelta: String(actualDeduct),
          unitId: match.item.unitId,
          actorId,
          reason: `Nấu món: ${row.recipeTitle}`,
        });

        deductedCount += 1;
      }

      await tx
        .update(mealPlanEntries)
        .set({ isCooked: true, cookedAt: new Date() })
        .where(eq(mealPlanEntries.id, entryId));

      await tx
        .update(recipes)
        .set({ cookCount: row.cookCount + 1 })
        .where(eq(recipes.id, row.entry.recipeId));

      return { alreadyCooked: false, deductedCount };
    });
  }
}

export const mealPlanService = new MealPlanService();
