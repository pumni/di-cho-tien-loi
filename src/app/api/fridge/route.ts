import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { fridgeItems, inventoryTransactions } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { loadCatalogIngredients, resolveIngredientId } from "@/lib/ingredient-lookup";
import { formatDateISO } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";

const createFridgeSchema = z.object({
  ingredientId: z.uuid().nullable().optional(),
  itemName: z.string().min(1).max(140),
  categoryId: z.uuid(),
  quantity: z.coerce.number().positive(),
  unitId: z.uuid(),
  storageLocation: z.enum(["cooler", "freezer", "pantry"]).default("cooler"),
  purchasedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET(req: Request) {
  try {
    const auth = await requireHousehold();
    const url = new URL(req.url);

    // Đồng bộ thông báo hạn dùng chạy nền sau khi trả danh sách để không cộng thêm
    // độ trễ truy vấn vào mỗi lần mở tab Tủ lạnh.
    after(async () => {
      try {
        await fridgeService.syncExpiryNotifications(auth.householdId, { minIntervalMs: 60_000 });
      } catch {
        // Best-effort: lỗi đồng bộ thông báo không ảnh hưởng dữ liệu tủ lạnh trả về.
      }
    });

    const items = await fridgeService.listActive(auth.householdId, {
      q: url.searchParams.get("q") ?? undefined,
      categoryId: url.searchParams.get("categoryId") ?? undefined,
      location: url.searchParams.get("location") ?? undefined,
      expiryState:
        (url.searchParams.get("expiryState") as "all" | "expiring" | "expired" | "fresh" | null) ??
        undefined,
    });
    return jsonOk(items);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    const body = createFridgeSchema.parse(await req.json());
    const purchasedDate = body.purchasedDate ?? formatDateISO(new Date());

    const created = await db.transaction(async (tx) => {
      const { catalogIngredients } = await loadCatalogIngredients(tx);
      const resolvedIngredientId = resolveIngredientId(
        body.itemName.trim(),
        body.ingredientId,
        catalogIngredients,
        body.categoryId
      );

      const [row] = await tx
        .insert(fridgeItems)
        .values({
          householdId: auth.householdId,
          ingredientId: resolvedIngredientId,
          itemName: body.itemName.trim(),
          categoryId: body.categoryId,
          quantity: String(body.quantity),
          unitId: body.unitId,
          storageLocation: body.storageLocation,
          purchasedDate,
          expiryDate: body.expiryDate,
          status: "active",
        })
        .returning();

      await tx.insert(inventoryTransactions).values({
        householdId: auth.householdId,
        fridgeItemId: row.id,
        ingredientId: resolvedIngredientId,
        categoryId: body.categoryId,
        itemName: row.itemName,
        txType: "purchase",
        quantityDelta: String(body.quantity),
        unitId: body.unitId,
        actorId: auth.userId,
        reason: "Thêm trực tiếp vào tủ lạnh",
      });

      return row;
    });

    fridgeService.invalidateExpirySyncThrottle(auth.householdId);
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
