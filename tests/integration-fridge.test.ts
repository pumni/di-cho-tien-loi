import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  foodCategories,
  fridgeItems,
  households,
  inventoryTransactions,
  units,
  users,
} from "@/db/schema";
import { addDaysISO, formatDateISO } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";
import { requireTestDatabaseUrl } from "../scripts/with-test-database";

const routeAuthContext = {
  userId: "",
  email: "fridge-integration@example.local",
  fullName: "Fridge Integration Tester",
  role: "owner" as const,
  householdId: "",
  householdRole: "owner" as const,
};
const requireHouseholdMock = mock(async () => routeAuthContext);
mock.module("@/lib/auth", () => ({ requireHousehold: requireHouseholdMock }));

const testDatabaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
if (process.env.DATABASE_URL !== testDatabaseUrl) {
  throw new Error("Integration test chỉ được chạy qua lệnh test:integration với DB test riêng.");
}

describe("Fridge PostgreSQL contracts", () => {
  let testUserId = "";
  let testHouseholdId = "";
  let catId = "";
  let gramUnitId = "";
  const additionalHouseholdIds: string[] = [];

  beforeEach(async () => {
    const [user] = await db
      .insert(users)
      .values({
        email: `fridge-it-${crypto.randomUUID()}@dichotienloi.local`,
        fullName: "Fridge Integration Tester",
        passwordHash: "hashed-placeholder",
        role: "owner",
        isActive: true,
      })
      .returning();
    testUserId = user.id;

    const [household] = await db
      .insert(households)
      .values({ name: "Fridge IT Household", ownerId: testUserId })
      .returning();
    testHouseholdId = household.id;
    routeAuthContext.userId = testUserId;
    routeAuthContext.householdId = testHouseholdId;

    const [category] = await db.select().from(foodCategories).limit(1);
    const [gram] = await db.select().from(units).where(eq(units.code, "g")).limit(1);
    if (!category || !gram) {
      throw new Error("Thiếu dữ liệu seed cho food_categories hoặc đơn vị g.");
    }
    catId = category.id;
    gramUnitId = gram.id;
  });

  afterEach(async () => {
    if (testHouseholdId) {
      await db.delete(households).where(eq(households.id, testHouseholdId));
    }
    for (const householdId of additionalHouseholdIds) {
      await db.delete(households).where(eq(households.id, householdId));
    }
    if (testUserId) {
      await db.delete(users).where(eq(users.id, testUserId));
    }
    testUserId = "";
    testHouseholdId = "";
    catId = "";
    gramUnitId = "";
    additionalHouseholdIds.length = 0;
  });

  test("rejects overconsumption without changing stock or writing a consume transaction", async () => {
    const today = formatDateISO(new Date());
    const [item] = await db
      .insert(fridgeItems)
      .values({
        householdId: testHouseholdId,
        itemName: "Khoai lang test",
        categoryId: catId,
        quantity: "250",
        unitId: gramUnitId,
        storageLocation: "pantry",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 5),
        status: "active",
      })
      .returning();

    await expect(
      fridgeService.consume(item.id, testHouseholdId, testUserId, 0.3, "kg")
    ).rejects.toMatchObject({ statusCode: 400, code: "INSUFFICIENT_QUANTITY" });

    const [unchanged] = await db.select().from(fridgeItems).where(eq(fridgeItems.id, item.id));
    const transactions = await db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.fridgeItemId, item.id));
    expect(Number(unchanged.quantity)).toBe(250);
    expect(unchanged.status).toBe("active");
    expect(transactions.filter((tx) => tx.txType === "consume")).toHaveLength(0);
  });

  test("marking food as wasted zeros stock and records its previous quantity", async () => {
    const today = formatDateISO(new Date());
    const [item] = await db
      .insert(fridgeItems)
      .values({
        householdId: testHouseholdId,
        itemName: "Rau cải test",
        categoryId: catId,
        quantity: "180",
        unitId: gramUnitId,
        storageLocation: "cooler",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 1),
        status: "active",
      })
      .returning();

    const wasted = await fridgeService.markWasted(item.id, testHouseholdId, testUserId, "Đã hỏng");
    const transactions = await db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.fridgeItemId, item.id));

    expect(wasted.status).toBe("wasted");
    expect(Number(wasted.quantity)).toBe(0);
    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({
      txType: "waste",
      reason: "Đã hỏng",
      actorId: testUserId,
    });
    expect(Number(transactions[0].quantityDelta)).toBe(180);
  });

  test("manual quantity adjustment updates stock and writes the delta transaction", async () => {
    const today = formatDateISO(new Date());
    const [item] = await db
      .insert(fridgeItems)
      .values({
        householdId: testHouseholdId,
        itemName: "Đậu xanh test",
        categoryId: catId,
        quantity: "100",
        unitId: gramUnitId,
        storageLocation: "pantry",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 5),
        status: "active",
      })
      .returning();
    const route = await import("../src/app/api/fridge/[id]/route");
    const response = await route.PATCH(
      new Request(`http://localhost/api/fridge/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quantity: 145, reason: "Cân lại" }),
      }),
      { params: Promise.resolve({ id: item.id }) }
    );
    const payload = await response.json();

    const transactions = await db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.fridgeItemId, item.id));
    expect(response.status).toBe(200);
    expect(Number(payload.data.quantity)).toBe(145);
    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({
      txType: "adjust",
      reason: "Cân lại",
      actorId: testUserId,
    });
    expect(Number(transactions[0].quantityDelta)).toBe(45);
  });

  test("concurrent consumption cannot spend the same stock twice", async () => {
    const today = formatDateISO(new Date());
    const [item] = await db
      .insert(fridgeItems)
      .values({
        householdId: testHouseholdId,
        itemName: "Bột gạo test",
        categoryId: catId,
        quantity: "300",
        unitId: gramUnitId,
        storageLocation: "pantry",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 5),
        status: "active",
      })
      .returning();

    const results = await Promise.allSettled([
      fridgeService.consume(item.id, testHouseholdId, testUserId, 0.2, "kg"),
      fridgeService.consume(item.id, testHouseholdId, testUserId, 0.2, "kg"),
    ]);
    const succeeded = results.filter((result) => result.status === "fulfilled");
    const failed = results.filter((result) => result.status === "rejected");
    const [after] = await db.select().from(fridgeItems).where(eq(fridgeItems.id, item.id));
    const transactions = await db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.fridgeItemId, item.id));

    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(Number(after.quantity)).toBe(100);
    expect(transactions.filter((tx) => tx.txType === "consume")).toHaveLength(1);
    expect(Number(transactions[0].quantityDelta)).toBe(200);
    if (failed[0]?.status === "rejected") {
      expect(failed[0].reason).toMatchObject({ statusCode: 400, code: "INSUFFICIENT_QUANTITY" });
    }
  });

  test("fridge PATCH cannot adjust an item owned by another household", async () => {
    const [foreignHousehold] = await db
      .insert(households)
      .values({ name: "Foreign IT Household", ownerId: testUserId })
      .returning();
    additionalHouseholdIds.push(foreignHousehold.id);

    const today = formatDateISO(new Date());
    const [foreignItem] = await db
      .insert(fridgeItems)
      .values({
        householdId: foreignHousehold.id,
        itemName: "Gạo nhà khác",
        categoryId: catId,
        quantity: "500",
        unitId: gramUnitId,
        storageLocation: "pantry",
        purchasedDate: today,
        expiryDate: addDaysISO(today, 5),
        status: "active",
      })
      .returning();
    const route = await import("../src/app/api/fridge/[id]/route");
    const response = await route.PATCH(
      new Request(`http://localhost/api/fridge/${foreignItem.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quantity: 100 }),
      }),
      { params: Promise.resolve({ id: foreignItem.id }) }
    );
    const payload = await response.json();

    const [unchanged] = await db
      .select()
      .from(fridgeItems)
      .where(eq(fridgeItems.id, foreignItem.id));
    const transactions = await db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.fridgeItemId, foreignItem.id));
    expect(response.status).toBe(404);
    expect(payload.error.code).toBe("NOT_FOUND");
    expect(Number(unchanged.quantity)).toBe(500);
    expect(transactions).toHaveLength(0);
  });
});
