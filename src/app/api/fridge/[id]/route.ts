import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fridgeItems, inventoryTransactions } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";

const patchFridgeSchema = z.object({
  itemName: z.string().min(1).max(140).optional(),
  quantity: z.coerce.number().min(0).optional(),
  storageLocation: z.enum(["cooler", "freezer", "pantry"]).optional(),
  expiryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  reason: z.string().max(255).optional(),
});

export async function PATCH(req: Request, context: RouteContext<"/api/fridge/[id]">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã thực phẩm");
    const body = patchFridgeSchema.parse(await req.json());

    const updates: Record<string, unknown> = {};
    if (body.itemName !== undefined) updates.itemName = body.itemName.trim();
    if (body.quantity !== undefined) updates.quantity = String(body.quantity);
    if (body.storageLocation !== undefined) updates.storageLocation = body.storageLocation;
    if (body.expiryDate !== undefined) updates.expiryDate = body.expiryDate;

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(fridgeItems)
        .where(and(eq(fridgeItems.id, validId), eq(fridgeItems.householdId, auth.householdId)))
        .limit(1);

      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Không tìm thấy thực phẩm.");
      }

      if (body.quantity !== undefined) {
        const prevQty = Number(existing.quantity);
        const newQty = Number(body.quantity);
        const delta = Number((newQty - prevQty).toFixed(3));
        if (newQty === 0) {
          updates.status = "consumed";
        } else if (existing.status === "consumed" && newQty > 0) {
          updates.status = "active";
        }

        if (delta !== 0) {
          await tx.insert(inventoryTransactions).values({
            householdId: auth.householdId,
            fridgeItemId: existing.id,
            ingredientId: existing.ingredientId,
            categoryId: existing.categoryId,
            itemName: (updates.itemName as string | undefined) ?? existing.itemName,
            txType: "adjust",
            quantityDelta: String(delta),
            unitId: existing.unitId,
            actorId: auth.userId,
            reason: body.reason?.trim() || "Điều chỉnh số lượng tồn kho",
          });
        }
      }

      const [row] = await tx
        .update(fridgeItems)
        .set(updates)
        .where(and(eq(fridgeItems.id, validId), eq(fridgeItems.householdId, auth.householdId)))
        .returning();

      return row;
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext<"/api/fridge/[id]">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã thực phẩm");

    const [deleted] = await db
      .delete(fridgeItems)
      .where(and(eq(fridgeItems.id, validId), eq(fridgeItems.householdId, auth.householdId)))
      .returning();

    if (!deleted) throw new AppError(404, "NOT_FOUND", "Không tìm thấy thực phẩm.");
    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
