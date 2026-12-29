import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { shoppingListItems, shoppingLists } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

const patchItemSchema = z.object({
  isPurchased: z.boolean().optional(),
  quantity: z.coerce.number().positive().optional(),
  itemName: z.string().min(1).max(140).optional(),
  note: z.string().max(255).nullable().optional(),
});

async function assertListOwnership(listId: string, householdId: string) {
  const [list] = await db
    .select({ id: shoppingLists.id })
    .from(shoppingLists)
    .where(and(eq(shoppingLists.id, listId), eq(shoppingLists.householdId, householdId)))
    .limit(1);
  if (!list) throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách.");
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id, itemId } = await context.params;
    await assertListOwnership(id, auth.householdId);
    const body = patchItemSchema.parse(await req.json());

    const updates: Record<string, unknown> = {};
    if (body.itemName !== undefined) updates.itemName = body.itemName.trim();
    if (body.quantity !== undefined) updates.quantity = String(body.quantity);
    if (body.note !== undefined) updates.note = body.note;
    if (body.isPurchased !== undefined) {
      updates.isPurchased = body.isPurchased;
      updates.purchasedAt = body.isPurchased ? new Date() : null;
    }

    const [updated] = await db
      .update(shoppingListItems)
      .set(updates)
      .where(and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.listId, id)))
      .returning();

    if (!updated) throw new AppError(404, "NOT_FOUND", "Không tìm thấy mặt hàng.");
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id, itemId } = await context.params;
    await assertListOwnership(id, auth.householdId);

    const [deleted] = await db
      .delete(shoppingListItems)
      .where(and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.listId, id)))
      .returning();

    if (!deleted) throw new AppError(404, "NOT_FOUND", "Không tìm thấy mặt hàng.");
    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
