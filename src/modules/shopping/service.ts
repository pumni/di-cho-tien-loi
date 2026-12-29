import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  foodCategories,
  fridgeItems,
  inventoryTransactions,
  shoppingListItems,
  shoppingLists,
  units,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { addDaysISO, formatDateISO } from "@/lib/utils";

export interface MoveToFridgeInputItem {
  itemId: string;
  expiryDate?: string;
  storageLocation?: "cooler" | "freezer" | "pantry";
}

export class ShoppingService {
  async listByHousehold(householdId: string) {
    const lists = await db
      .select()
      .from(shoppingLists)
      .where(eq(shoppingLists.householdId, householdId))
      .orderBy(desc(shoppingLists.targetDate), desc(shoppingLists.createdAt));

    if (lists.length === 0) return [];

    const items = await db
      .select()
      .from(shoppingListItems)
      .where(
        inArray(
          shoppingListItems.listId,
          lists.map((l) => l.id)
        )
      );

    return lists.map((list) => {
      const listItems = items.filter((i) => i.listId === list.id);
      const purchasedCount = listItems.filter((i) => i.isPurchased).length;
      return {
        ...list,
        totalItems: listItems.length,
        purchasedCount,
      };
    });
  }

  async getListDetail(listId: string, householdId: string) {
    const [list] = await db
      .select()
      .from(shoppingLists)
      .where(
        and(eq(shoppingLists.id, listId), eq(shoppingLists.householdId, householdId))
      )
      .limit(1);

    if (!list) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách mua sắm.");
    }

    const items = await db
      .select({
        id: shoppingListItems.id,
        listId: shoppingListItems.listId,
        ingredientId: shoppingListItems.ingredientId,
        itemName: shoppingListItems.itemName,
        categoryId: shoppingListItems.categoryId,
        categoryName: foodCategories.name,
        defaultShelfLifeDays: foodCategories.defaultShelfLifeDays,
        quantity: shoppingListItems.quantity,
        unitId: shoppingListItems.unitId,
        unitCode: units.code,
        unitLabel: units.label,
        isPurchased: shoppingListItems.isPurchased,
        movedToFridge: shoppingListItems.movedToFridge,
        note: shoppingListItems.note,
        purchasedAt: shoppingListItems.purchasedAt,
      })
      .from(shoppingListItems)
      .innerJoin(foodCategories, eq(shoppingListItems.categoryId, foodCategories.id))
      .innerJoin(units, eq(shoppingListItems.unitId, units.id))
      .where(eq(shoppingListItems.listId, listId));

    return { ...list, items };
  }

  async movePurchasedToFridge(
    listId: string,
    householdId: string,
    actorId: string,
    overrides: MoveToFridgeInputItem[] = []
  ) {
    const detail = await this.getListDetail(listId, householdId);
    const overrideMap = new Map(overrides.map((o) => [o.itemId, o]));

    const targets = detail.items.filter(
      (i) =>
        i.isPurchased &&
        !i.movedToFridge &&
        (overrides.length === 0 || overrideMap.has(i.id))
    );

    if (targets.length === 0) {
      throw new AppError(
        400,
        "NO_ITEMS_TO_MOVE",
        "Không có mặt hàng đã mua nào sẵn sàng chuyển vào tủ lạnh."
      );
    }

    const today = formatDateISO(new Date());

    const created = await db.transaction(async (tx) => {
      const insertedFridge = [];

      for (const item of targets) {
        const meta = overrideMap.get(item.id);
        const expiryDate =
          meta?.expiryDate ?? addDaysISO(today, item.defaultShelfLifeDays || 7);
        const storageLocation = meta?.storageLocation ?? "cooler";

        const [fridgeRow] = await tx
          .insert(fridgeItems)
          .values({
            householdId,
            ingredientId: item.ingredientId,
            itemName: item.itemName,
            categoryId: item.categoryId,
            quantity: item.quantity,
            unitId: item.unitId,
            storageLocation,
            purchasedDate: today,
            expiryDate,
            status: "active",
          })
          .returning();

        await tx
          .update(shoppingListItems)
          .set({ movedToFridge: true })
          .where(eq(shoppingListItems.id, item.id));

        await tx.insert(inventoryTransactions).values({
          householdId,
          fridgeItemId: fridgeRow.id,
          ingredientId: item.ingredientId,
          categoryId: item.categoryId,
          itemName: item.itemName,
          txType: "purchase",
          quantityDelta: item.quantity,
          unitId: item.unitId,
          actorId,
          reason: `Mua từ danh sách: ${detail.title}`,
        });

        insertedFridge.push(fridgeRow);
      }

      return insertedFridge;
    });

    return { movedCount: created.length, createdItems: created };
  }
}

export const shoppingService = new ShoppingService();
