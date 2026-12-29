import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { ingredients } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { normalizeText } from "@/lib/utils";

const patchIngredientSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  categoryId: z.uuid().optional(),
  defaultUnitId: z.uuid().optional(),
  aliases: z.array(z.string().min(1).max(120)).optional(),
  isVerified: z.boolean().optional(),
});

export async function PATCH(req: Request, context: RouteContext<"/api/admin/ingredients/[id]">) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã nguyên liệu");
    const body = patchIngredientSchema.parse(await req.json());

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) {
      updates.name = body.name.trim();
      updates.normalizedName = normalizeText(body.name);
    }
    if (body.categoryId !== undefined) updates.categoryId = body.categoryId;
    if (body.defaultUnitId !== undefined) updates.defaultUnitId = body.defaultUnitId;
    if (body.aliases !== undefined) {
      updates.aliases = Array.from(new Set(body.aliases.map((a) => a.trim()).filter(Boolean)));
    }
    if (body.isVerified !== undefined) updates.isVerified = body.isVerified;

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const [updated] = await db
      .update(ingredients)
      .set(updates)
      .where(eq(ingredients.id, validId))
      .returning();

    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy nguyên liệu chuẩn.");
    }

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext<"/api/admin/ingredients/[id]">) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã nguyên liệu");

    const [deleted] = await db
      .delete(ingredients)
      .where(eq(ingredients.id, validId))
      .returning({ id: ingredients.id });

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy nguyên liệu chuẩn.");
    }

    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
