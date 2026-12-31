import { and, desc, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  foodCategories,
  fridgeItems,
  inventoryTransactions,
  shoppingListItems,
  shoppingLists,
  units,
  users,
} from "@/db/schema";
import {
  pickFallbackCategory,
  resolveIngredientCategory,
  suggestStorageLocation,
} from "@/lib/catalog";
import { AppError } from "@/lib/errors";
import { loadCatalogIngredients } from "@/lib/ingredient-lookup";
import { ingredientsMatch } from "@/lib/ingredient-matcher";
import { loadUnitConverter } from "@/lib/unit-loader";
import { addDaysISO, formatDateISO } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";

export interface MoveToFridgeInputItem {
  itemId: string;
  expiryDate?: string;
  storageLocation?: "cooler" | "freezer" | "pantry";
}

export interface BatchShoppingItemInput {
  ingredientId?: string | null;
  itemName: string;
  quantity: number;
  unitId?: string;
  unitCode?: string;
  categoryId?: string;
  note?: string | null;
}

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function listVisibilityFilter(householdId: string, userId?: string) {
  return userId
    ? and(
        eq(shoppingLists.householdId, householdId),
        or(eq(shoppingLists.isShared, true), eq(shoppingLists.createdBy, userId))
      )
    : eq(shoppingLists.householdId, householdId);
}

export class ShoppingService {
  async listByHousehold(householdId: string, userId?: string) {
    const rows = await db
      .select({
        list: shoppingLists,
        totalItems: sql<number>`count(${shoppingListItems.id})::int`,
        purchasedCount: sql<number>`count(${shoppingListItems.id}) filter (where ${shoppingListItems.isPurchased})::int`,
      })
      .from(shoppingLists)
      .leftJoin(shoppingListItems, eq(shoppingListItems.listId, shoppingLists.id))
      .where(listVisibilityFilter(householdId, userId))
      .groupBy(shoppingLists.id)
      .orderBy(desc(shoppingLists.targetDate), desc(shoppingLists.createdAt));

    return rows.map(({ list, totalItems, purchasedCount }) => ({
      ...list,
      totalItems,
      purchasedCount,
    }));
  }

  /** Đếm nhanh số mặt hàng chưa mua trong các danh sách người dùng được xem. */
  async countUnpurchased(householdId: string, userId?: string) {
    const [row] = await db
      .select({ value: sql<number>`count(*)::int` })
      .from(shoppingListItems)
      .innerJoin(shoppingLists, eq(shoppingListItems.listId, shoppingLists.id))
      .where(
        and(listVisibilityFilter(householdId, userId), eq(shoppingListItems.isPurchased, false))
      );
    return row?.value ?? 0;
  }

  async getListDetail(listId: string, householdId: string, userId?: string) {
    const [listRows, items] = await Promise.all([
      db
        .select()
        .from(shoppingLists)
        .where(and(eq(shoppingLists.id, listId), eq(shoppingLists.householdId, householdId)))
        .limit(1),
      db
        .select({
          id: shoppingListItems.id,
          listId: shoppingListItems.listId,
          ingredientId: shoppingListItems.ingredientId,
          itemName: shoppingListItems.itemName,
          categoryId: shoppingListItems.categoryId,
          categoryName: foodCategories.name,
          categorySlug: foodCategories.slug,
          defaultShelfLifeDays: foodCategories.defaultShelfLifeDays,
          quantity: shoppingListItems.quantity,
          unitId: shoppingListItems.unitId,
          unitCode: units.code,
          unitLabel: units.label,
          isPurchased: shoppingListItems.isPurchased,
          movedToFridge: shoppingListItems.movedToFridge,
          assignedTo: shoppingListItems.assignedTo,
          assignedToName: users.fullName,
          note: shoppingListItems.note,
          purchasedAt: shoppingListItems.purchasedAt,
        })
        .from(shoppingListItems)
        .innerJoin(foodCategories, eq(shoppingListItems.categoryId, foodCategories.id))
        .innerJoin(units, eq(shoppingListItems.unitId, units.id))
        .leftJoin(users, eq(shoppingListItems.assignedTo, users.id))
        .where(eq(shoppingListItems.listId, listId)),
    ]);

    const [list] = listRows;
    if (!list) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách mua sắm.");
    }

    if (userId && !list.isShared && list.createdBy !== userId) {
      throw new AppError(403, "FORBIDDEN", "Danh sách mua sắm này đang ở chế độ riêng tư.");
    }

    return { ...list, items };
  }

  /**
   * Atomically add a batch of items to an existing list (merging quantities for
   * matching unpurchased rows with compatible units) inside the supplied transaction.
   */
  async addItemsBatchInTx(
    tx: DbTx,
    listId: string,
    householdId: string,
    userId: string,
    incoming: BatchShoppingItemInput[]
  ) {
    if (incoming.length === 0) {
      throw new AppError(400, "EMPTY_BATCH", "Không có mặt hàng nào để thêm.");
    }

    const [list] = await tx
      .select()
      .from(shoppingLists)
      .where(and(eq(shoppingLists.id, listId), eq(shoppingLists.householdId, householdId)))
      .limit(1);

    if (!list) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách mua sắm đích.");
    }

    if (!list.isShared && list.createdBy !== userId) {
      throw new AppError(403, "FORBIDDEN", "Danh sách mua sắm này đang ở chế độ riêng tư.");
    }

    const categories = await tx
      .select({ id: foodCategories.id, slug: foodCategories.slug })
      .from(foodCategories);
    const unitRows = await tx.select().from(units);
    const converter = await loadUnitConverter(tx);
    const { catalogIngredients, aliasIndex } = await loadCatalogIngredients(tx);
    const existingItems = await tx
      .select({
        id: shoppingListItems.id,
        ingredientId: shoppingListItems.ingredientId,
        itemName: shoppingListItems.itemName,
        quantity: shoppingListItems.quantity,
        unitId: shoppingListItems.unitId,
        unitCode: units.code,
      })
      .from(shoppingListItems)
      .innerJoin(units, eq(shoppingListItems.unitId, units.id))
      .where(and(eq(shoppingListItems.listId, listId), eq(shoppingListItems.isPurchased, false)));

    const defaultCat = pickFallbackCategory(categories);
    if (!defaultCat) {
      throw new AppError(500, "MISSING_CATALOG", "Chưa có danh mục thực phẩm chuẩn.");
    }

    const unitById = new Map(unitRows.map((u) => [u.id, u]));
    const unitByCode = new Map(unitRows.map((u) => [u.code, u]));
    const fallbackUnit = unitRows[0];
    if (!fallbackUnit) {
      throw new AppError(500, "MISSING_CATALOG", "Chưa có đơn vị tính chuẩn.");
    }

    const mutableExisting = existingItems.map((e) => ({
      ...e,
      numericQty: Number(e.quantity),
      dirty: false,
    }));

    let addedCount = 0;
    let mergedCount = 0;

    for (const raw of incoming) {
      const name = raw.itemName.trim();
      const qty = Number(raw.quantity);
      if (!name || !Number.isFinite(qty) || qty <= 0) continue;

      const resolvedUnit =
        (raw.unitId ? unitById.get(raw.unitId) : undefined) ??
        (raw.unitCode ? unitByCode.get(raw.unitCode) : undefined) ??
        fallbackUnit;

      const resolvedCat = resolveIngredientCategory(
        name,
        raw.ingredientId,
        catalogIngredients,
        raw.categoryId ?? defaultCat.id
      );
      const finalCategoryId = raw.categoryId ?? resolvedCat.categoryId;

      const matchRow = mutableExisting.find(
        (ex) =>
          ingredientsMatch(
            { ingredientId: resolvedCat.ingredientId, name },
            { ingredientId: ex.ingredientId, name: ex.itemName },
            aliasIndex
          ) &&
          (ex.unitCode === resolvedUnit.code ||
            converter.canConvert(resolvedUnit.code, ex.unitCode))
      );

      if (matchRow) {
        const delta =
          matchRow.unitCode === resolvedUnit.code
            ? qty
            : converter.convert(qty, resolvedUnit.code, matchRow.unitCode);
        matchRow.numericQty = Number((matchRow.numericQty + delta).toFixed(3));
        matchRow.dirty = true;
        mergedCount += 1;
      } else {
        const [inserted] = await tx
          .insert(shoppingListItems)
          .values({
            listId,
            ingredientId: resolvedCat.ingredientId,
            itemName: name,
            categoryId: finalCategoryId,
            quantity: String(Number(qty.toFixed(3))),
            unitId: resolvedUnit.id,
            note: raw.note?.trim() || null,
            isPurchased: false,
          })
          .returning({ id: shoppingListItems.id });

        mutableExisting.push({
          id: inserted.id,
          ingredientId: resolvedCat.ingredientId,
          itemName: name,
          quantity: String(Number(qty.toFixed(3))),
          unitId: resolvedUnit.id,
          unitCode: resolvedUnit.code,
          numericQty: Number(qty.toFixed(3)),
          dirty: false,
        });
        addedCount += 1;
      }
    }

    for (const row of mutableExisting) {
      if (!row.dirty) continue;
      await tx
        .update(shoppingListItems)
        .set({ quantity: String(row.numericQty) })
        .where(eq(shoppingListItems.id, row.id));
    }

    return {
      list,
      addedCount,
      mergedCount,
      itemsAdded: addedCount + mergedCount,
    };
  }

  async addItemsBatch(
    listId: string,
    householdId: string,
    userId: string,
    items: BatchShoppingItemInput[]
  ) {
    return db.transaction((tx) => this.addItemsBatchInTx(tx, listId, householdId, userId, items));
  }

  /**
   * Create a new shopping list and populate it atomically, or merge into an existing targetListId.
   */
  async addMissingItemsToList(params: {
    householdId: string;
    userId: string;
    items: BatchShoppingItemInput[];
    targetListId?: string | null;
    newListTitle?: string;
    periodType?: "daily" | "weekly";
  }) {
    const { householdId, userId, items, targetListId, newListTitle, periodType = "daily" } = params;
    const today = formatDateISO(new Date());

    return db.transaction(async (tx) => {
      let listId = targetListId ?? null;
      let createdNew = false;

      if (!listId) {
        const [createdList] = await tx
          .insert(shoppingLists)
          .values({
            householdId,
            title: newListTitle?.trim() || `Nguyên liệu cần mua (${today})`,
            periodType,
            targetDate: today,
            isShared: true,
            createdBy: userId,
          })
          .returning();
        listId = createdList.id;
        createdNew = true;
      }

      const result = await this.addItemsBatchInTx(tx, listId, householdId, userId, items);
      return { ...result, createdNew };
    });
  }

  async movePurchasedToFridge(
    listId: string,
    householdId: string,
    actorId: string,
    overrides: MoveToFridgeInputItem[] = []
  ) {
    const detail = await this.getListDetail(listId, householdId, actorId);
    const overrideMap = new Map(overrides.map((o) => [o.itemId, o]));

    const targets = detail.items.filter(
      (i) => i.isPurchased && !i.movedToFridge && (overrides.length === 0 || overrideMap.has(i.id))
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
      const converter = await loadUnitConverter(tx);
      const { aliasIndex } = await loadCatalogIngredients(tx);
      const activeFridgeRows = await tx
        .select({
          item: fridgeItems,
          unitCode: units.code,
        })
        .from(fridgeItems)
        .innerJoin(units, eq(fridgeItems.unitId, units.id))
        .where(and(eq(fridgeItems.householdId, householdId), eq(fridgeItems.status, "active")));

      const insertedFridge = [];

      for (const item of targets) {
        const meta = overrideMap.get(item.id);
        const expiryDate = meta?.expiryDate ?? addDaysISO(today, item.defaultShelfLifeDays || 7);
        const storageLocation = meta?.storageLocation ?? suggestStorageLocation(item.categorySlug);

        // Merge into existing active batch with same canonical ingredient, expiry date, location & compatible unit
        const existingMatch = activeFridgeRows.find(
          (f) =>
            f.item.expiryDate === expiryDate &&
            f.item.storageLocation === storageLocation &&
            ingredientsMatch(
              { ingredientId: item.ingredientId, name: item.itemName },
              { ingredientId: f.item.ingredientId, name: f.item.itemName },
              aliasIndex
            ) &&
            (f.unitCode === item.unitCode || converter.canConvert(item.unitCode, f.unitCode))
        );

        let fridgeRow: typeof fridgeItems.$inferSelect;
        if (existingMatch) {
          const addQty =
            existingMatch.unitCode === item.unitCode
              ? Number(item.quantity)
              : converter.convert(Number(item.quantity), item.unitCode, existingMatch.unitCode);
          const mergedQty = Number((Number(existingMatch.item.quantity) + addQty).toFixed(3));
          const [updated] = await tx
            .update(fridgeItems)
            .set({ quantity: String(mergedQty) })
            .where(eq(fridgeItems.id, existingMatch.item.id))
            .returning();
          existingMatch.item = updated;
          fridgeRow = updated;
        } else {
          const [inserted] = await tx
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
          activeFridgeRows.push({ item: inserted, unitCode: item.unitCode });
          fridgeRow = inserted;
        }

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

    await fridgeService.syncExpiryNotifications(householdId);

    return { movedCount: created.length, createdItems: created };
  }
}

export const shoppingService = new ShoppingService();
