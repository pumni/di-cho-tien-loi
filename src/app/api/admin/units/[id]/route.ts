import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { units } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { invalidateUnitConverterCache } from "@/lib/unit-loader";

const patchUnitSchema = z.object({
  label: z.string().min(1).max(40).optional(),
  dimension: z.enum(["mass", "volume", "count"]).optional(),
});

export async function PATCH(req: Request, context: RouteContext<"/api/admin/units/[id]">) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã đơn vị tính");
    const body = patchUnitSchema.parse(await req.json());

    const updates: Record<string, unknown> = {};
    if (body.label !== undefined) updates.label = body.label.trim();
    if (body.dimension !== undefined) updates.dimension = body.dimension;

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const [updated] = await db.update(units).set(updates).where(eq(units.id, validId)).returning();

    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy đơn vị tính.");
    }

    invalidateUnitConverterCache();
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext<"/api/admin/units/[id]">) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã đơn vị tính");

    const [deleted] = await db.delete(units).where(eq(units.id, validId)).returning();

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy đơn vị tính.");
    }

    invalidateUnitConverterCache();
    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
