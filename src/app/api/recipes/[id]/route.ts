import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { recipeIngredients, recipes } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { loadCatalogIngredients, resolveIngredientId } from "@/lib/ingredient-lookup";

const patchRecipeSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  description: z.string().min(4).max(600).optional(),
  instructions: z.string().min(5).max(5000).optional(),
  prepMinutes: z.coerce.number().int().min(5).max(480).optional(),
  servings: z.coerce.number().int().min(1).max(20).optional(),
  cuisineTags: z.array(z.string().min(1).max(40)).optional(),
  allergenTags: z.array(z.string().min(1).max(40)).optional(),
  isApproved: z.boolean().optional(),
  ingredients: z
    .array(
      z.object({
        ingredientId: z.uuid().nullable().optional(),
        displayName: z.string().min(1).max(140),
        quantity: z.coerce.number().positive(),
        unitId: z.uuid(),
        isOptional: z.boolean().optional().default(false),
      })
    )
    .min(1)
    .optional(),
});

export async function PATCH(req: Request, context: RouteContext<"/api/recipes/[id]">) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã công thức");
    const body = patchRecipeSchema.parse(await req.json());

    const [existing] = await db.select().from(recipes).where(eq(recipes.id, validId)).limit(1);

    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy công thức.");
    }

    if (auth.role !== "admin" && existing.createdBy !== auth.userId) {
      throw new AppError(403, "FORBIDDEN", "Bạn không có quyền sửa công thức này.");
    }

    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = body.title.trim();
    if (body.description !== undefined) updates.description = body.description.trim();
    if (body.instructions !== undefined) updates.instructions = body.instructions.trim();
    if (body.prepMinutes !== undefined) updates.prepMinutes = body.prepMinutes;
    if (body.servings !== undefined) updates.servings = body.servings;
    if (body.cuisineTags !== undefined) {
      updates.cuisineTags = body.cuisineTags.map((t) => t.trim()).filter(Boolean);
    }
    if (body.allergenTags !== undefined) {
      updates.allergenTags = body.allergenTags.map((t) => t.trim()).filter(Boolean);
    }
    if (body.isApproved !== undefined) {
      if (auth.role !== "admin") {
        throw new AppError(403, "FORBIDDEN", "Chỉ quản trị viên mới có quyền duyệt công thức.");
      }
      updates.isApproved = body.isApproved;
    }

    if (Object.keys(updates).length === 0 && body.ingredients === undefined) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const updated = await db.transaction(async (tx) => {
      let row = existing;
      if (Object.keys(updates).length > 0) {
        const [saved] = await tx
          .update(recipes)
          .set(updates)
          .where(eq(recipes.id, validId))
          .returning();
        row = saved;
      }

      if (body.ingredients !== undefined) {
        const { catalogIngredients } = await loadCatalogIngredients(tx);
        await tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, validId));
        await tx.insert(recipeIngredients).values(
          body.ingredients.map((ing) => {
            const displayName = ing.displayName.trim();
            return {
              recipeId: validId,
              ingredientId: resolveIngredientId(displayName, ing.ingredientId, catalogIngredients),
              displayName,
              quantity: String(ing.quantity),
              unitId: ing.unitId,
              isOptional: ing.isOptional,
            };
          })
        );
      }

      return row;
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteContext<"/api/recipes/[id]">) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã công thức");

    const [existing] = await db.select().from(recipes).where(eq(recipes.id, validId)).limit(1);

    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy công thức.");
    }

    if (auth.role !== "admin" && existing.createdBy !== auth.userId) {
      throw new AppError(403, "FORBIDDEN", "Bạn không có quyền xóa công thức này.");
    }

    await db.delete(recipes).where(eq(recipes.id, validId));
    return jsonOk({ deletedId: validId });
  } catch (err) {
    return handleApiError(err);
  }
}
