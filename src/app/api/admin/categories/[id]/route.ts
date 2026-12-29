import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { foodCategories } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { normalizeText } from "@/lib/utils";

const patchCategorySchema = z.object({
  name: z.string().min(2).max(80).optional(),
  storageTip: z.string().min(4).max(400).optional(),
  defaultShelfLifeDays: z.coerce.number().int().min(1).max(365).optional(),
});

export async function PATCH(req: Request, context: RouteContext<"/api/admin/categories/[id]">) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh mục");
    const body = patchCategorySchema.parse(await req.json());

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) {
      updates.name = body.name.trim();
      updates.slug = normalizeText(body.name).replace(/\s+/g, "-");
    }
    if (body.storageTip !== undefined) updates.storageTip = body.storageTip.trim();
    if (body.defaultShelfLifeDays !== undefined) {
      updates.defaultShelfLifeDays = body.defaultShelfLifeDays;
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const [updated] = await db
      .update(foodCategories)
      .set(updates)
      .where(eq(foodCategories.id, validId))
      .returning();

    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh mục thực phẩm.");
    }

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext<"/api/admin/categories/[id]">) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh mục");

    const [deleted] = await db
      .delete(foodCategories)
      .where(eq(foodCategories.id, validId))
      .returning();

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh mục thực phẩm.");
    }

    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
