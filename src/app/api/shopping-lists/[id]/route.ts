import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { shoppingLists } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { shoppingService } from "@/modules/shopping/service";

const patchSchema = z.object({
  title: z.string().min(2).max(140).optional(),
  isShared: z.boolean().optional(),
  periodType: z.enum(["daily", "weekly"]).optional(),
});

export async function GET(_req: Request, context: RouteContext<"/api/shopping-lists/[id]">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh sách mua sắm");
    const detail = await shoppingService.getListDetail(validId, auth.householdId, auth.userId);
    return jsonOk(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request, context: RouteContext<"/api/shopping-lists/[id]">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh sách mua sắm");
    const body = patchSchema.parse(await req.json());

    if (Object.keys(body).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const detail = await shoppingService.getListDetail(validId, auth.householdId, auth.userId);

    if (
      body.isShared !== undefined &&
      detail.createdBy !== auth.userId &&
      auth.householdRole !== "owner" &&
      auth.role !== "admin"
    ) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Chỉ người tạo danh sách hoặc chủ hộ mới có thể thay đổi chế độ chia sẻ."
      );
    }

    const [updated] = await db
      .update(shoppingLists)
      .set(body)
      .where(and(eq(shoppingLists.id, validId), eq(shoppingLists.householdId, auth.householdId)))
      .returning();

    if (!updated) throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách.");
    emitShoppingEvent(auth.householdId, "lists_changed", updated.id);
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext<"/api/shopping-lists/[id]">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh sách mua sắm");

    const detail = await shoppingService.getListDetail(validId, auth.householdId, auth.userId);

    if (
      detail.createdBy !== auth.userId &&
      auth.householdRole !== "owner" &&
      auth.role !== "admin"
    ) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Chỉ người tạo danh sách hoặc chủ hộ mới có thể xóa danh sách này."
      );
    }

    const [deleted] = await db
      .delete(shoppingLists)
      .where(and(eq(shoppingLists.id, validId), eq(shoppingLists.householdId, auth.householdId)))
      .returning();

    if (!deleted) throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách.");
    emitShoppingEvent(auth.householdId, "lists_changed", deleted.id);
    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
