import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fridgeItems } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

const patchFridgeSchema = z.object({
  itemName: z.string().min(1).max(140).optional(),
  quantity: z.coerce.number().min(0).optional(),
  storageLocation: z.enum(["cooler", "freezer", "pantry"]).optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const body = patchFridgeSchema.parse(await req.json());

    const updates: Record<string, unknown> = {};
    if (body.itemName !== undefined) updates.itemName = body.itemName.trim();
    if (body.quantity !== undefined) updates.quantity = String(body.quantity);
    if (body.storageLocation !== undefined) updates.storageLocation = body.storageLocation;
    if (body.expiryDate !== undefined) updates.expiryDate = body.expiryDate;

    const [updated] = await db
      .update(fridgeItems)
      .set(updates)
      .where(and(eq(fridgeItems.id, id), eq(fridgeItems.householdId, auth.householdId)))
      .returning();

    if (!updated) throw new AppError(404, "NOT_FOUND", "Không tìm thấy thực phẩm.");
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;

    const [deleted] = await db
      .delete(fridgeItems)
      .where(and(eq(fridgeItems.id, id), eq(fridgeItems.householdId, auth.householdId)))
      .returning();

    if (!deleted) throw new AppError(404, "NOT_FOUND", "Không tìm thấy thực phẩm.");
    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
