import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  aiRecommendationCache,
  foodCategories,
  fridgeItems,
  households,
  inventoryTransactions,
  mealPlanEntries,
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
import type { IRecommendationStrategy } from "@/services/ai/types";
import { requireTestDatabaseUrl } from "../scripts/with-test-database";

const testDatabaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
if (process.env.DATABASE_URL !== testDatabaseUrl) {
  throw new Error("Integration test chỉ được chạy qua lệnh test:integration với DB test riêng.");
}

describe("PostgreSQL service integration flows", () => {
  let testUserId = "";
  let testHouseholdId = "";
  let catId = "";
  let gramUnitId = "";

  const additionalUserIds: string[] = [];

  beforeEach(async () => {
    const email = `it-${crypto.randomUUID()}@dichotienloi.local`;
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
    if (!cat || !g) {
      throw new Error("Thiếu dữ liệu seed cho food_categories hoặc đơn vị g.");
    }
    catId = cat.id;
    gramUnitId = g.id;
  });

  afterEach(async () => {
    if (testHouseholdId) {
      await db.delete(households).where(eq(households.id, testHouseholdId));
    }
    for (const userId of additionalUserIds) {
      await db.delete(users).where(eq(users.id, userId));
    }
    if (testUserId) {
      await db.delete(users).where(eq(users.id, testUserId));
    }
    testUserId = "";
    testHouseholdId = "";
    catId = "";
    gramUnitId = "";
    additionalUserIds.length = 0;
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

  test("Flow 2: Meal plan -> cook -> safe AI recommendations without inventory mutation", async () => {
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

    const [fridgeItem] = await db
      .insert(fridgeItems)
      .values({
        householdId: testHouseholdId,
        itemName: "Cà chua",
        categoryId: catId,
        quantity: "400",
        unitId: gramUnitId,
        storageLocation: "cooler",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 1),
        status: "active",
      })
      .returning();

    const strategy: IRecommendationStrategy = {
      metadata: { kind: "gemini", model: "integration-test", displayName: "Mock AI" },
      async recommend() {
        return [
          {
            title: "Canh chua tôm",
            description: "Món có hải sản để kiểm tra bộ lọc dị ứng.",
            prepMinutes: 20,
            servings: 2,
            ingredients: [{ name: "Tôm sú", quantity: 200, unitCode: "g" }],
            steps: ["Nấu tôm với cà chua."],
            allergenTags: [],
          },
          {
            title: "Trứng chiên cà chua",
            description: "Món phù hợp với nguyên liệu trong tủ lạnh.",
            prepMinutes: 15,
            servings: 2,
            ingredients: [
              { name: "Cà chua", quantity: 200, unitCode: "g" },
              { name: "Trứng gà", quantity: 2, unitCode: "qua" },
            ],
            steps: ["Chiên trứng cùng cà chua."],
            allergenTags: [],
          },
        ];
      },
    };
    const facade = new MealRecommendationFacade(strategy, undefined, undefined, {
      disablePersistence: true,
    });
    const aiRes = await facade.getRecommendations(
      {
        householdId: testHouseholdId,
        fridgeItems: [
          {
            id: fridgeItem.id,
            itemName: "Cà chua",
            normalizedName: "ca chua",
            quantity: Number(fridgeItem.quantity),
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

    expect(aiRes.source).toBe("ai");
    expect(aiRes.suggestions.map((suggestion) => suggestion.title)).toEqual([
      "Trứng chiên cà chua",
    ]);
    expect(aiRes.suggestions.some((suggestion) => suggestion.title.includes("tôm"))).toBe(false);

    const [afterRecommendation] = await db
      .select()
      .from(fridgeItems)
      .where(eq(fridgeItems.id, fridgeItem.id));
    const transactions = await db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.fridgeItemId, fridgeItem.id));
    expect(Number(afterRecommendation.quantity)).toBe(400);
    expect(transactions).toHaveLength(0);
  });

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
    additionalUserIds.push(otherUser.id);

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
    ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });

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

  test("Flow 9: Persistent AI cache returns hits and ignores expired rows", async () => {
    let providerCalls = 0;
    const strategy: IRecommendationStrategy = {
      metadata: { kind: "gemini", model: "cache-test", displayName: "Mock Cache AI" },
      async recommend() {
        providerCalls += 1;
        return [
          {
            title: "Cháo bí đỏ",
            description: "Món thử cache AI với provider giả.",
            prepMinutes: 20,
            servings: 2,
            ingredients: [{ name: "Bí đỏ", quantity: 100, unitCode: "g" }],
            steps: ["Nấu bí đỏ."],
            allergenTags: [],
          },
        ];
      },
    };
    const facade = new MealRecommendationFacade(strategy);
    const context = {
      householdId: testHouseholdId,
      fridgeItems: [],
      servings: 2,
      maxPrepMinutes: 30,
      cuisinePreference: "Việt Nam",
      prioritizeExpiring: false,
      allergies: [],
    };

    const first = await facade.getRecommendations(context, testUserId);
    const cached = await facade.getRecommendations(context, testUserId);
    expect(first.source).toBe("ai");
    expect(cached.source).toBe("cache");
    expect(providerCalls).toBe(1);

    await db
      .update(aiRecommendationCache)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(aiRecommendationCache.householdId, testHouseholdId));
    const refreshed = await facade.getRecommendations(context, testUserId);

    expect(refreshed.source).toBe("ai");
    expect(providerCalls).toBe(2);
  });

  test("Flow 10: valid AI result survives cache persistence failure", async () => {
    let providerCalls = 0;
    const strategy: IRecommendationStrategy = {
      metadata: { kind: "gemini", model: "m".repeat(121), displayName: "Mock Cache AI" },
      async recommend() {
        providerCalls += 1;
        return [
          {
            title: "Cháo bí đỏ",
            description: "Món thử lỗi ghi cache với provider giả.",
            prepMinutes: 20,
            servings: 2,
            ingredients: [{ name: "Bí đỏ", quantity: 100, unitCode: "g" }],
            steps: ["Nấu bí đỏ."],
            allergenTags: [],
          },
        ];
      },
    };
    const facade = new MealRecommendationFacade(strategy);
    const context = {
      householdId: testHouseholdId,
      fridgeItems: [],
      servings: 2,
      maxPrepMinutes: 30,
      cuisinePreference: "Việt Nam",
      prioritizeExpiring: false,
      allergies: [],
    };
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});

    try {
      const result = await facade.getRecommendations(context, testUserId);
      const contextHash = facade.buildContextHash(context);
      const cachedRows = await db
        .select()
        .from(aiRecommendationCache)
        .where(
          and(
            eq(aiRecommendationCache.householdId, testHouseholdId),
            eq(aiRecommendationCache.contextHash, contextHash)
          )
        );

      expect(result.source).toBe("ai");
      expect(result.suggestions).toHaveLength(1);
      expect(providerCalls).toBe(1);
      expect(cachedRows).toHaveLength(0);
      expect(errorSpy.mock.calls.some(([message]) => message === "[AI_CACHE_WRITE_ERROR]")).toBe(
        true
      );
      expect(errorSpy.mock.calls.some(([message]) => message === "[AI_LOG_ERROR]")).toBe(true);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
