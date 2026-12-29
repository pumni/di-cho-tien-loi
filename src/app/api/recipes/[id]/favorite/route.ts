import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { favoriteRecipes, recipes } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";

export async function POST(_req: Request, context: RouteContext<"/api/recipes/[id]/favorite">) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã công thức");

    const [recipe] = await db
      .select({ id: recipes.id })
      .from(recipes)
      .where(eq(recipes.id, validId))
      .limit(1);

    if (!recipe) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy công thức.");
    }

    const [existing] = await db
      .select()
      .from(favoriteRecipes)
      .where(and(eq(favoriteRecipes.userId, auth.userId), eq(favoriteRecipes.recipeId, validId)))
      .limit(1);

    if (existing) {
      await db
        .delete(favoriteRecipes)
        .where(and(eq(favoriteRecipes.userId, auth.userId), eq(favoriteRecipes.recipeId, validId)));
      return jsonOk({ isFavorite: false });
    }

    await db.insert(favoriteRecipes).values({ userId: auth.userId, recipeId: validId });
    return jsonOk({ isFavorite: true });
  } catch (err) {
    return handleApiError(err);
  }
}
