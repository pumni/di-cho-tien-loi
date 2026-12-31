import { and, asc, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  foodCategories,
  fridgeItems,
  inventoryTransactions,
  notifications,
  units,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { loadUnitConverter } from "@/lib/unit-loader";
import { addDaysISO, daysUntil, formatDateISO } from "@/lib/utils";

export interface FridgeListFilters {
  q?: string;
  categoryId?: string;
  location?: string;
  expiryState?: "all" | "expiring" | "expired" | "fresh";
}

export interface SyncExpiryOptions {
  minIntervalMs?: number;
}

const globalExpirySync = globalThis as unknown as {
  __expirySyncLastRun?: Map<string, number>;
};

function getExpirySyncMap(): Map<string, number> {
  if (!globalExpirySync.__expirySyncLastRun) {
    globalExpirySync.__expirySyncLastRun = new Map();
  }
  return globalExpirySync.__expirySyncLastRun;
}

export class FridgeService {
  async listActive(householdId: string, filters: FridgeListFilters = {}) {
    const rows = await db
      .select({
        id: fridgeItems.id,
        householdId: fridgeItems.householdId,
        ingredientId: fridgeItems.ingredientId,
        itemName: fridgeItems.itemName,
        categoryId: fridgeItems.categoryId,
        categoryName: foodCategories.name,
        storageTip: foodCategories.storageTip,
        quantity: fridgeItems.quantity,
        unitId: fridgeItems.unitId,
        unitCode: units.code,
        unitLabel: units.label,
        storageLocation: fridgeItems.storageLocation,
        purchasedDate: fridgeItems.purchasedDate,
        expiryDate: fridgeItems.expiryDate,
        status: fridgeItems.status,
      })
      .from(fridgeItems)
      .innerJoin(foodCategories, eq(fridgeItems.categoryId, foodCategories.id))
      .innerJoin(units, eq(fridgeItems.unitId, units.id))
      .where(and(eq(fridgeItems.householdId, householdId), eq(fridgeItems.status, "active")))
      .orderBy(asc(fridgeItems.expiryDate));

    return rows
      .map((r) => {
        const dLeft = daysUntil(r.expiryDate);
        const expiryState = dLeft < 0 ? "expired" : dLeft <= 3 ? "expiring" : "fresh";
        return { ...r, daysLeft: dLeft, expiryState };
      })
      .filter((r) => {
        if (filters.q && !r.itemName.toLowerCase().includes(filters.q.toLowerCase())) {
          return false;
        }
        if (filters.categoryId && r.categoryId !== filters.categoryId) return false;
        if (filters.location && r.storageLocation !== filters.location) return false;
        if (
          filters.expiryState &&
          filters.expiryState !== "all" &&
          r.expiryState !== filters.expiryState
        ) {
          return false;
        }
        return true;
      });
  }

  /** Đếm nhanh số lô đang sắp hết hạn/quá hạn cho badge điều hướng. */
  async countExpiring(householdId: string) {
    const threshold = addDaysISO(formatDateISO(new Date()), 3);
    const [row] = await db
      .select({ value: sql<number>`count(*)::int` })
      .from(fridgeItems)
      .where(
        and(
          eq(fridgeItems.householdId, householdId),
          eq(fridgeItems.status, "active"),
          lte(fridgeItems.expiryDate, threshold)
        )
      );
    return row?.value ?? 0;
  }

  async consume(
    itemId: string,
    householdId: string,
    actorId: string,
    quantityToUse: number,
    unitCode?: string,
    reason?: string
  ) {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          item: fridgeItems,
          unitCode: units.code,
        })
        .from(fridgeItems)
        .innerJoin(units, eq(fridgeItems.unitId, units.id))
        .where(and(eq(fridgeItems.id, itemId), eq(fridgeItems.householdId, householdId)))
        .limit(1)
        .for("update", { of: fridgeItems });

      if (row?.item.status !== "active") {
        throw new AppError(404, "NOT_FOUND", "Không tìm thấy thực phẩm còn tồn trong kho.");
      }

      let deductInItemUnit = quantityToUse;
      if (unitCode && unitCode !== row.unitCode) {
        const converter = await loadUnitConverter(tx);
        if (!converter.canConvert(unitCode, row.unitCode)) {
          throw new AppError(
            400,
            "UNIT_MISMATCH",
            `Không thể quy đổi từ đơn vị "${unitCode}" sang "${row.unitCode}".`
          );
        }
        deductInItemUnit = converter.convert(quantityToUse, unitCode, row.unitCode);
      }

      const currentQty = Number(row.item.quantity);
      if (deductInItemUnit > currentQty + 0.0001) {
        throw new AppError(
          400,
          "INSUFFICIENT_QUANTITY",
          `Số lượng sử dụng vượt quá tồn kho (${currentQty} ${row.unitCode}).`
        );
      }

      const newQty = Math.max(0, Number((currentQty - deductInItemUnit).toFixed(3)));
      const newStatus = newQty === 0 ? "consumed" : "active";

      const [updated] = await tx
        .update(fridgeItems)
        .set({ quantity: String(newQty), status: newStatus })
        .where(eq(fridgeItems.id, itemId))
        .returning();

      await tx.insert(inventoryTransactions).values({
        householdId,
        fridgeItemId: itemId,
        ingredientId: row.item.ingredientId,
        categoryId: row.item.categoryId,
        itemName: row.item.itemName,
        txType: "consume",
        quantityDelta: String(deductInItemUnit),
        unitId: row.item.unitId,
        actorId,
        reason: reason ?? "Sử dụng trong bữa ăn",
      });

      if (newStatus === "consumed") {
        await tx
          .update(notifications)
          .set({ isRead: true })
          .where(
            and(
              eq(notifications.householdId, householdId),
              eq(notifications.refFridgeItemId, itemId)
            )
          );
      }

      return updated;
    });
  }

  async markWasted(itemId: string, householdId: string, actorId: string, reason?: string) {
    return db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(fridgeItems)
        .where(and(eq(fridgeItems.id, itemId), eq(fridgeItems.householdId, householdId)))
        .limit(1);

      if (item?.status !== "active") {
        throw new AppError(404, "NOT_FOUND", "Không tìm thấy thực phẩm trong kho.");
      }

      const [updated] = await tx
        .update(fridgeItems)
        .set({ status: "wasted", quantity: "0" })
        .where(eq(fridgeItems.id, itemId))
        .returning();

      await tx.insert(inventoryTransactions).values({
        householdId,
        fridgeItemId: itemId,
        ingredientId: item.ingredientId,
        categoryId: item.categoryId,
        itemName: item.itemName,
        txType: "waste",
        quantityDelta: item.quantity,
        unitId: item.unitId,
        actorId,
        reason: reason ?? "Hết hạn / hỏng phải bỏ đi",
      });

      await tx
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(eq(notifications.householdId, householdId), eq(notifications.refFridgeItemId, itemId))
        );

      return updated;
    });
  }

  invalidateExpirySyncThrottle(householdId: string) {
    getExpirySyncMap().delete(householdId);
  }

  async syncExpiryNotifications(householdId: string, options: SyncExpiryOptions = {}) {
    const minIntervalMs = options.minIntervalMs ?? 0;
    const syncMap = getExpirySyncMap();
    if (minIntervalMs > 0) {
      const lastRun = syncMap.get(householdId);
      if (lastRun !== undefined && Date.now() - lastRun < minIntervalMs) {
        return;
      }
    }
    const previousLastRun = syncMap.get(householdId);
    syncMap.set(householdId, Date.now());

    try {
      const today = formatDateISO(new Date());
      const threshold = addDaysISO(today, 3);

      const [expiring, existing] = await Promise.all([
        db
          .select({
            id: fridgeItems.id,
            itemName: fridgeItems.itemName,
            expiryDate: fridgeItems.expiryDate,
          })
          .from(fridgeItems)
          .where(
            and(
              eq(fridgeItems.householdId, householdId),
              eq(fridgeItems.status, "active"),
              lte(fridgeItems.expiryDate, threshold)
            )
          ),
        db
          .select({ refId: notifications.refFridgeItemId, type: notifications.type })
          .from(notifications)
          .where(eq(notifications.householdId, householdId)),
      ]);

      if (expiring.length === 0) return;

      const existingKeys = new Set(existing.map((e) => `${e.refId}:${e.type}`));
      const toInsert: Array<typeof notifications.$inferInsert> = [];

      for (const item of expiring) {
        const dLeft = daysUntil(item.expiryDate);
        const type = dLeft < 0 ? "expired" : "expiring_soon";
        const key = `${item.id}:${type}`;
        if (existingKeys.has(key)) continue;

        const title =
          type === "expired"
            ? `${item.itemName} đã hết hạn`
            : `${item.itemName} sắp hết hạn (còn ${dLeft} ngày)`;
        const message =
          type === "expired"
            ? `Vui lòng kiểm tra và đánh dấu hủy nếu không còn dùng được.`
            : `Hãy ưu tiên sử dụng "${item.itemName}" hoặc bấm Gợi ý món ăn AI để tránh lãng phí.`;

        toInsert.push({
          householdId,
          type,
          title,
          message,
          refFridgeItemId: item.id,
          isRead: false,
        });
      }

      if (toInsert.length > 0) {
        await db
          .insert(notifications)
          .values(toInsert)
          .onConflictDoNothing({
            target: [notifications.householdId, notifications.refFridgeItemId, notifications.type],
          });
      }
    } catch (error) {
      if (previousLastRun === undefined) {
        syncMap.delete(householdId);
      } else {
        syncMap.set(householdId, previousLastRun);
      }
      throw error;
    }
  }
}

export const fridgeService = new FridgeService();
