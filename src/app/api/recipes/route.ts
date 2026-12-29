import { desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { favoriteRecipes, recipeIngredients, recipes, units, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { normalizeText } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";

const createRecipeSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().min(4).max(600),
  instructions: z.string().min(5).max(5000),
  prepMinutes: z.coerce.number().int().min(5).max(480).default(30),
  servings: z.coerce.number().int().min(1).max(20).default(2),
  cuisineTags: z.array(z.string().min(1).max(40)).optional().default(["Việt Nam"]),
  allergenTags: z.array(z.string().min(1).max(40)).optional().default([]),
  ingredients: z
    .array(
      z.object({
        displayName: z.string().min(1).max(140),
        quantity: z.coerce.number().positive(),
        unitId: z.uuid(),
        isOptional: z.boolean().optional().default(false),
      })
    )
    .min(1),
});

export async function GET(req: Request) {
  try {
    const auth = await requireAuth();
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const favoritesOnly = url.searchParams.get("favoritesOnly") === "true";
    const popularOnly = url.searchParams.get("popularOnly") === "true";

    const recipesQuery =
      auth.role === "admin"
        ? db
            .select({
              id: recipes.id,
              title: recipes.title,
              description: recipes.description,
              instructions: recipes.instructions,
              prepMinutes: recipes.prepMinutes,
              servings: recipes.servings,
              cuisineTags: recipes.cuisineTags,
              allergenTags: recipes.allergenTags,
              isSystem: recipes.isSystem,
              isApproved: recipes.isApproved,
              createdBy: recipes.createdBy,
              creatorName: users.fullName,
              creatorEmail: users.email,
              cookCount: recipes.cookCount,
              createdAt: recipes.createdAt,
            })
            .from(recipes)
            .leftJoin(users, eq(recipes.createdBy, users.id))
            .orderBy(desc(recipes.cookCount))
        : db
            .select({
              id: recipes.id,
              title: recipes.title,
              description: recipes.description,
              instructions: recipes.instructions,
              prepMinutes: recipes.prepMinutes,
              servings: recipes.servings,
              cuisineTags: recipes.cuisineTags,
              allergenTags: recipes.allergenTags,
              isSystem: recipes.isSystem,
              isApproved: recipes.isApproved,
              createdBy: recipes.createdBy,
              creatorName: users.fullName,
              creatorEmail: users.email,
              cookCount: recipes.cookCount,
              createdAt: recipes.createdAt,
            })
            .from(recipes)
            .leftJoin(users, eq(recipes.createdBy, users.id))
            .where(or(eq(recipes.isApproved, true), eq(recipes.createdBy, auth.userId)))
            .orderBy(desc(recipes.cookCount));

    const [allRecipes, allIngs, favs, fridge] = await Promise.all([
      recipesQuery,
      db
        .select({
          recipeId: recipeIngredients.recipeId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitId: recipeIngredients.unitId,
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
    const popularIds = new Set(
      [...allRecipes]
        .filter((r) => r.cookCount > 0)
        .sort((a, b) => b.cookCount - a.cookCount)
        .slice(0, 3)
        .map((r) => r.id)
    );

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
          isPopular: popularIds.has(r.id),
          matchedCount,
          matchRatio: ings.length > 0 ? Number((matchedCount / ings.length).toFixed(2)) : 0,
        };
      })
      .filter((r) => {
        if (favoritesOnly && !r.isFavorite) return false;
        if (popularOnly && !r.isPopular) return false;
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

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    const body = createRecipeSchema.parse(await req.json());

    const created = await db.transaction(async (tx) => {
      const [recipe] = await tx
        .insert(recipes)
        .values({
          title: body.title.trim(),
          description: body.description.trim(),
          instructions: body.instructions.trim(),
          prepMinutes: body.prepMinutes,
          servings: body.servings,
          cuisineTags: body.cuisineTags,
          allergenTags: body.allergenTags,
          isSystem: false,
          isApproved: auth.role === "admin",
          createdBy: auth.userId,
        })
        .returning();

      await tx.insert(recipeIngredients).values(
        body.ingredients.map((ing) => ({
          recipeId: recipe.id,
          displayName: ing.displayName.trim(),
          quantity: String(ing.quantity),
          unitId: ing.unitId,
          isOptional: ing.isOptional,
        }))
      );

      return recipe;
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
