import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { favoriteRecipes, recipeIngredients, recipes, units } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { normalizeText } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";

export async function GET(req: Request) {
  try {
    const auth = await requireAuth();
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const favoritesOnly = url.searchParams.get("favoritesOnly") === "true";

    const [allRecipes, allIngs, favs, fridge] = await Promise.all([
      db
        .select()
        .from(recipes)
        .where(eq(recipes.isApproved, true))
        .orderBy(desc(recipes.cookCount)),
      db
        .select({
          recipeId: recipeIngredients.recipeId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitCode: units.code,
          unitLabel: units.label,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id)),
      db
        .select({ recipeId: favoriteRecipes.recipeId })
        .from(favoriteRecipes)
        .where(eq(favoriteRecipes.userId, auth.userId)),
      auth.householdId ? fridgeService.listActive(auth.householdId) : Promise.resolve([]),
    ]);

    const favSet = new Set(favs.map((f) => f.recipeId));
    const fridgeNorms = fridge.map((f) => normalizeText(f.itemName));

    const result = allRecipes
      .map((r) => {
        const ings = allIngs.filter((i) => i.recipeId === r.id);
        const matchedCount = ings.filter((i) => {
          const n = normalizeText(i.displayName);
          return fridgeNorms.some((fn) => fn === n || fn.includes(n) || n.includes(fn));
        }).length;

        return {
          ...r,
          ingredients: ings,
          isFavorite: favSet.has(r.id),
          matchedCount,
          matchRatio: ings.length > 0 ? Number((matchedCount / ings.length).toFixed(2)) : 0,
        };
      })
      .filter((r) => {
        if (favoritesOnly && !r.isFavorite) return false;
        if (q) {
          const inTitle = r.title.toLowerCase().includes(q);
          const inIng = r.ingredients.some((i) => i.displayName.toLowerCase().includes(q));
          if (!inTitle && !inIng) return false;
        }
        return true;
      });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
