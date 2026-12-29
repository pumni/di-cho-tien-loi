import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { favoriteRecipes } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;

    const [existing] = await db
      .select()
      .from(favoriteRecipes)
      .where(
        and(eq(favoriteRecipes.userId, auth.userId), eq(favoriteRecipes.recipeId, id))
      )
      .limit(1);

    if (existing) {
      await db
        .delete(favoriteRecipes)
        .where(
          and(eq(favoriteRecipes.userId, auth.userId), eq(favoriteRecipes.recipeId, id))
        );
      return jsonOk({ isFavorite: false });
    }

    await db.insert(favoriteRecipes).values({ userId: auth.userId, recipeId: id });
    return jsonOk({ isFavorite: true });
  } catch (err) {
    return handleApiError(err);
  }
}
