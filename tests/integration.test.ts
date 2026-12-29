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
  notifications,
  recipeIngredients,
  recipes,
  shoppingListItems,
  shoppingLists,
  units,
  users,
} from "@/db/schema";
import { addDaysISO, formatDateISO } from "@/lib/utils";
import {
  deleteHouseholdProvider,
  getActiveHouseholdProviderId,
  listHouseholdProviders,
  resolveHouseholdStrategy,
  selectHouseholdProvider,
  upsertHouseholdProvider,
} from "@/modules/ai-config/service";
import { fridgeService } from "@/modules/fridge/service";
import { mealPlanService } from "@/modules/meal-plan/service";
import { shoppingService } from "@/modules/shopping/service";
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

    const [recipe] = await db.select().from(recipes).where(eq(recipes.isApproved, true)).limit(1);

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

    const missing = await mealPlanService.computeMissingIngredients(plan.id, testHouseholdId);
    expect(Array.isArray(missing)).toBe(true);

    const cookRes = await mealPlanService.markEntryCooked(entry.id, testHouseholdId, testUserId);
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
    expect(["ai", "fallback_rule_based"]).toContain(aiRes.source);
  }, 30000);

  test("Flow 3: FIFO multi-batch deduction, private list 403, and notification deduplication", async () => {
    const today = formatDateISO(new Date());

    // Private list created by another user must throw 403
    const [otherUser] = await db
      .insert(users)
      .values({
        email: `other-${Date.now()}@dichotienloi.local`,
        fullName: "Other Member",
        passwordHash: "hashed-placeholder",
        role: "member",
        isActive: true,
      })
      .returning();

    const [privateList] = await db
      .insert(shoppingLists)
      .values({
        householdId: testHouseholdId,
        title: "Private list",
        periodType: "daily",
        targetDate: today,
        isShared: false,
        createdBy: otherUser.id,
      })
      .returning();

    await expect(
      shoppingService.getListDetail(privateList.id, testHouseholdId, testUserId)
    ).rejects.toThrow();

    await db.delete(shoppingLists).where(eq(shoppingLists.id, privateList.id));
    await db.delete(users).where(eq(users.id, otherUser.id));

    // Create 2 FIFO batches of a unique test ingredient
    const uniqueName = `Bí đỏ test ${Date.now()}`;
    const [batchSoon] = await db
      .insert(fridgeItems)
      .values({
        householdId: testHouseholdId,
        itemName: uniqueName,
        categoryId: catId,
        quantity: "150",
        unitId: gramUnitId,
        storageLocation: "cooler",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 1),
        status: "active",
      })
      .returning();

    const [batchLater] = await db
      .insert(fridgeItems)
      .values({
        householdId: testHouseholdId,
        itemName: uniqueName,
        categoryId: catId,
        quantity: "400",
        unitId: gramUnitId,
        storageLocation: "cooler",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 7),
        status: "active",
      })
      .returning();

    // Concurrent syncExpiryNotifications must not duplicate
    await Promise.all([
      fridgeService.syncExpiryNotifications(testHouseholdId),
      fridgeService.syncExpiryNotifications(testHouseholdId),
    ]);
    const notifs = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.householdId, testHouseholdId),
          eq(notifications.refFridgeItemId, batchSoon.id)
        )
      );
    expect(notifs.length).toBe(1);

    // Recipe requiring 300g for 2 servings; cook entry with 2 servings -> deducts 150g from soon + 150g from later
    const [fifoRecipe] = await db
      .insert(recipes)
      .values({
        title: `Món FIFO ${Date.now()}`,
        description: "Test FIFO deduction",
        instructions: "Nấu",
        prepMinutes: 15,
        servings: 2,
        isSystem: false,
        isApproved: false,
        createdBy: testUserId,
      })
      .returning();

    await db.insert(recipeIngredients).values({
      recipeId: fifoRecipe.id,
      displayName: uniqueName,
      quantity: "300",
      unitId: gramUnitId,
      isOptional: false,
    });

    const plan = await mealPlanService.getOrCreateWeeklyPlan(
      testHouseholdId,
      testUserId,
      today,
      addDaysISO(today, 6)
    );
    const [entry] = await db
      .insert(mealPlanEntries)
      .values({
        mealPlanId: plan.id,
        mealDate: today,
        mealSlot: "lunch",
        recipeId: fifoRecipe.id,
        servings: 2,
      })
      .returning();

    const preview = await mealPlanService.previewCookDeductions(entry.id, testHouseholdId);
    expect(preview.deductions.length).toBe(2);
    expect(preview.deductions[0].fridgeItemId).toBe(batchSoon.id);
    expect(preview.deductions[0].deductQty).toBe(150);
    expect(preview.deductions[1].fridgeItemId).toBe(batchLater.id);
    expect(preview.deductions[1].deductQty).toBe(150);

    const cookRes = await mealPlanService.markEntryCooked(entry.id, testHouseholdId, testUserId);
    expect(cookRes.deductedCount).toBe(2);

    const [afterSoon] = await db.select().from(fridgeItems).where(eq(fridgeItems.id, batchSoon.id));
    const [afterLater] = await db
      .select()
      .from(fridgeItems)
      .where(eq(fridgeItems.id, batchLater.id));
    expect(Number(afterSoon.quantity)).toBe(0);
    expect(afterSoon.status).toBe("consumed");
    expect(Number(afterLater.quantity)).toBe(250);

    await db.delete(recipes).where(eq(recipes.id, fifoRecipe.id));
  });

  test("Flow 4: Atomic batch shopping merge (g + kg) and recipe check/cook", async () => {
    const today = formatDateISO(new Date());
    const [list] = await db
      .insert(shoppingLists)
      .values({
        householdId: testHouseholdId,
        title: "IT Merge List",
        periodType: "weekly",
        targetDate: today,
        isShared: true,
        createdBy: testUserId,
      })
      .returning();

    const first = await shoppingService.addItemsBatch(list.id, testHouseholdId, testUserId, [
      { itemName: "Cà chua", quantity: 300, unitCode: "g" },
      { itemName: "Hành lá", quantity: 1, unitCode: "bo" },
    ]);
    expect(first.addedCount).toBe(2);
    expect(first.mergedCount).toBe(0);

    // Add 0.2 kg Cà chua -> should merge into existing 300 g row -> 500 g
    const second = await shoppingService.addItemsBatch(list.id, testHouseholdId, testUserId, [
      { itemName: "Cà chua", quantity: 0.2, unitCode: "kg" },
    ]);
    expect(second.addedCount).toBe(0);
    expect(second.mergedCount).toBe(1);

    const detail = await shoppingService.getListDetail(list.id, testHouseholdId, testUserId);
    const tomatoRow = detail.items.find((i) => i.itemName === "Cà chua");
    expect(Number(tomatoRow?.quantity)).toBe(500);
    expect(tomatoRow?.unitCode).toBe("g");
  });

  test("Flow 5: Save multiple custom AI providers and select one for the household", async () => {
    const first = await upsertHouseholdProvider(
      testHouseholdId,
      null,
      {
        displayName: "IT Provider One",
        kind: "openai_compatible",
        baseUrl: "https://api.openai.com/v1",
        model: "test-model-one",
      },
      testUserId
    );
    const second = await upsertHouseholdProvider(
      testHouseholdId,
      null,
      {
        displayName: "IT Provider Two",
        kind: "openai_compatible",
        baseUrl: "https://api.openai.com/v1",
        model: "test-model-two",
      },
      testUserId
    );

    expect((await listHouseholdProviders(testHouseholdId)).map((provider) => provider.id)).toEqual(
      expect.arrayContaining([first.id, second.id])
    );
    expect(await getActiveHouseholdProviderId(testHouseholdId)).toBeNull();

    await selectHouseholdProvider(testHouseholdId, second.id);
    expect(await getActiveHouseholdProviderId(testHouseholdId)).toBe(second.id);
    const strategy = await resolveHouseholdStrategy(testHouseholdId);
    expect(strategy?.metadata.configId).toBe(second.id);
    expect(strategy?.metadata.model).toBe("test-model-two");

    await selectHouseholdProvider(testHouseholdId, null);
    expect(await getActiveHouseholdProviderId(testHouseholdId)).toBeNull();

    await deleteHouseholdProvider(testHouseholdId, first.id);
    await deleteHouseholdProvider(testHouseholdId, second.id);
    expect(await listHouseholdProviders(testHouseholdId)).toHaveLength(0);
  });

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
