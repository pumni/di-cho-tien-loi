import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { householdMembers, shoppingListItems, shoppingLists } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";

const patchItemSchema = z.object({
  isPurchased: z.boolean().optional(),
  quantity: z.coerce.number().positive().optional(),
  itemName: z.string().min(1).max(140).optional(),
  categoryId: z.uuid().optional(),
  unitId: z.uuid().optional(),
  assignedTo: z.uuid().nullable().optional(),
  note: z.string().max(255).nullable().optional(),
});

async function assertListOwnership(listId: string, householdId: string, userId: string) {
  const [list] = await db
    .select({
      id: shoppingLists.id,
      isShared: shoppingLists.isShared,
      createdBy: shoppingLists.createdBy,
    })
    .from(shoppingLists)
    .where(and(eq(shoppingLists.id, listId), eq(shoppingLists.householdId, householdId)))
    .limit(1);
  if (!list) throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách.");
  if (!list.isShared && list.createdBy !== userId) {
    throw new AppError(403, "FORBIDDEN", "Danh sách mua sắm này đang ở chế độ riêng tư.");
  }
}

export async function PATCH(
  req: Request,
  context: RouteContext<"/api/shopping-lists/[id]/items/[itemId]">
) {
  try {
    const auth = await requireHousehold();
    const { id, itemId } = await context.params;
    const validListId = parseUuid(id, "Mã danh sách mua sắm");
    const validItemId = parseUuid(itemId, "Mã mặt hàng");
    await assertListOwnership(validListId, auth.householdId, auth.userId);
    const body = patchItemSchema.parse(await req.json());

    const [existing] = await db
      .select({
        id: shoppingListItems.id,
        movedToFridge: shoppingListItems.movedToFridge,
      })
      .from(shoppingListItems)
      .where(and(eq(shoppingListItems.id, validItemId), eq(shoppingListItems.listId, validListId)))
      .limit(1);

    if (!existing) throw new AppError(404, "NOT_FOUND", "Không tìm thấy mặt hàng.");

    if (existing.movedToFridge && body.isPurchased === false) {
      throw new AppError(
        400,
        "ALREADY_MOVED_TO_FRIDGE",
        "Mặt hàng đã chuyển vào tủ lạnh, không thể bỏ đánh dấu đã mua."
      );
    }

    const updates: Record<string, unknown> = {};
    if (body.itemName !== undefined) updates.itemName = body.itemName.trim();
    if (body.quantity !== undefined) updates.quantity = String(body.quantity);
    if (body.categoryId !== undefined) updates.categoryId = body.categoryId;
    if (body.unitId !== undefined) updates.unitId = body.unitId;
    if (body.note !== undefined) updates.note = body.note;
    if (body.isPurchased !== undefined) {
      updates.isPurchased = body.isPurchased;
      updates.purchasedAt = body.isPurchased ? new Date() : null;
    }
    if (body.assignedTo !== undefined) {
      if (body.assignedTo !== null) {
        const [member] = await db
          .select({ userId: householdMembers.userId })
          .from(householdMembers)
          .where(
            and(
              eq(householdMembers.householdId, auth.householdId),
              eq(householdMembers.userId, body.assignedTo)
            )
          )
          .limit(1);
        if (!member) {
          throw new AppError(
            400,
            "INVALID_ASSIGNEE",
            "Người được phân công không thuộc nhóm gia đình này."
          );
        }
      }
      updates.assignedTo = body.assignedTo;
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const [updated] = await db
      .update(shoppingListItems)
      .set(updates)
      .where(and(eq(shoppingListItems.id, validItemId), eq(shoppingListItems.listId, validListId)))
      .returning();

    if (!updated) throw new AppError(404, "NOT_FOUND", "Không tìm thấy mặt hàng.");
    emitShoppingEvent(auth.householdId, "list_updated", validListId);
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: RouteContext<"/api/shopping-lists/[id]/items/[itemId]">
) {
  try {
    const auth = await requireHousehold();
    const { id, itemId } = await context.params;
    const validListId = parseUuid(id, "Mã danh sách mua sắm");
    const validItemId = parseUuid(itemId, "Mã mặt hàng");
    await assertListOwnership(validListId, auth.householdId, auth.userId);

    const [deleted] = await db
      .delete(shoppingListItems)
      .where(and(eq(shoppingListItems.id, validItemId), eq(shoppingListItems.listId, validListId)))
      .returning();

    if (!deleted) throw new AppError(404, "NOT_FOUND", "Không tìm thấy mặt hàng.");
    emitShoppingEvent(auth.householdId, "list_updated", validListId);
    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
