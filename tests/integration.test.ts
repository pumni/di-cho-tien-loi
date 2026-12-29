import { afterAll, describe, expect, test } from "bun:test";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  foodCategories,
  fridgeItems,
  households,
  inventoryTransactions,
  mealPlanEntries,
  mealPlans,
  recipes,
  shoppingListItems,
  shoppingLists,
  units,
  users,
} from "@/db/schema";
import { addDaysISO, formatDateISO } from "@/lib/utils";
import { shoppingService } from "@/modules/shopping/service";
import { fridgeService } from "@/modules/fridge/service";
import { mealPlanService } from "@/modules/meal-plan/service";
import { MealRecommendationFacade } from "@/services/ai/facade";

describe("Integration E2E flows (PostgreSQL)", () => {
  let testUserId = "";
  let testHouseholdId = "";
  let catId = "";
  let gramUnitId = "";

  test("Setup isolated test household", async () => {
    const email = `it-${Date.now()}@dichotienloi.local`;
    const [u] = await db
      .insert(users)
      .values({
        email,
        fullName: "Integration Tester",
        passwordHash: "hashed-placeholder",
        role: "owner",
        isActive: true,
      })
      .returning();
    testUserId = u.id;

    const [h] = await db
      .insert(households)
      .values({
        name: "IT Test Household",
        ownerId: u.id,
      })
      .returning();
    testHouseholdId = h.id;

    const [cat] = await db.select().from(foodCategories).limit(1);
    const [g] = await db.select().from(units).where(eq(units.code, "g")).limit(1);
    catId = cat.id;
    gramUnitId = g.id;

    expect(testHouseholdId).toBeTruthy();
  });

  test("Flow 1: Shopping list -> move to fridge -> consume with unit conversion", async () => {
    const today = formatDateISO(new Date());
    const [list] = await db
      .insert(shoppingLists)
      .values({
        householdId: testHouseholdId,
        title: "IT Shopping List",
        periodType: "daily",
        targetDate: today,
        isShared: true,
        createdBy: testUserId,
      })
      .returning();

    const [item] = await db
      .insert(shoppingListItems)
      .values({
        listId: list.id,
        itemName: "Cà chua",
        categoryId: catId,
        quantity: "500",
        unitId: gramUnitId,
        isPurchased: true,
        purchasedAt: new Date(),
      })
      .returning();

    const moveRes = await shoppingService.movePurchasedToFridge(
      list.id,
      testHouseholdId,
      testUserId,
      [
        {
          itemId: item.id,
          expiryDate: addDaysISO(today, 2),
          storageLocation: "cooler",
        },
      ]
    );

    expect(moveRes.movedCount).toBe(1);
    const createdFridgeId = moveRes.createdItems[0].id;

    // Consume 0.2 kg from 500 g -> should leave 300 g
    const afterConsume = await fridgeService.consume(
      createdFridgeId,
      testHouseholdId,
      testUserId,
      0.2,
      "kg",
      "IT test consume"
    );

    expect(Number(afterConsume.quantity)).toBe(300);

    const txs = await db
      .select()
      .from(inventoryTransactions)
      .where(
        and(
          eq(inventoryTransactions.householdId, testHouseholdId),
          eq(inventoryTransactions.fridgeItemId, createdFridgeId)
        )
      );

    expect(txs.some((t) => t.txType === "purchase")).toBe(true);
    expect(txs.some((t) => t.txType === "consume")).toBe(true);
  });

  test("Flow 2: Meal plan -> compute missing -> mark cooked -> AI recommend", async () => {
    const today = formatDateISO(new Date());
    const plan = await mealPlanService.getOrCreateWeeklyPlan(
      testHouseholdId,
      testUserId,
      today,
      addDaysISO(today, 6)
    );

    const [recipe] = await db
      .select()
      .from(recipes)
      .where(eq(recipes.isApproved, true))
      .limit(1);

    const [entry] = await db
      .insert(mealPlanEntries)
      .values({
        mealPlanId: plan.id,
        mealDate: today,
        mealSlot: "dinner",
        recipeId: recipe.id,
        servings: 2,
      })
      .returning();

    const missing = await mealPlanService.computeMissingIngredients(
      plan.id,
      testHouseholdId
    );
    expect(Array.isArray(missing)).toBe(true);

    const cookRes = await mealPlanService.markEntryCooked(
      entry.id,
      testHouseholdId,
      testUserId
    );
    expect(cookRes.alreadyCooked).toBe(false);

    // Run AI facade with allergy filtering & expiring item priority
    const facade = new MealRecommendationFacade();
    const aiRes = await facade.getRecommendations(
      {
        householdId: testHouseholdId,
        fridgeItems: [
          {
            id: "f1",
            itemName: "Cà chua",
            normalizedName: "ca chua",
            quantity: 300,
            unitCode: "g",
            expiryDate: addDaysISO(today, 1),
            daysLeft: 1,
            isExpiringSoon: true,
          },
        ],
        servings: 2,
        maxPrepMinutes: 30,
        cuisinePreference: "Việt Nam",
        prioritizeExpiring: true,
        allergies: ["đậu phộng", "hải sản"],
      },
      testUserId,
      true
    );

    expect(aiRes.suggestions.length).toBeGreaterThan(0);
    expect(["gemini", "fallback_rule_based"]).toContain(aiRes.source);
  }, 20000);

  afterAll(async () => {
    if (testHouseholdId) {
      await db.delete(fridgeItems).where(eq(fridgeItems.householdId, testHouseholdId));
      await db.delete(mealPlans).where(eq(mealPlans.householdId, testHouseholdId));
      await db.delete(shoppingLists).where(eq(shoppingLists.householdId, testHouseholdId));
      await db.delete(households).where(eq(households.id, testHouseholdId));
    }
    if (testUserId) {
      await db.delete(users).where(eq(users.id, testUserId));
    }
  });
});
