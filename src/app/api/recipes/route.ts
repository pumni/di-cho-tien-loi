import { desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { favoriteRecipes, recipeIngredients, recipes, units, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { loadCatalogIngredients, resolveIngredientId } from "@/lib/ingredient-lookup";
import { ingredientsMatch } from "@/lib/ingredient-matcher";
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
        ingredientId: z.uuid().nullable().optional(),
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

    const [allRecipes, allIngs, favs, fridge, { aliasIndex }] = await Promise.all([
      recipesQuery,
      db
        .select({
          recipeId: recipeIngredients.recipeId,
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitId: recipeIngredients.unitId,
          unitCode: units.code,
          unitLabel: units.label,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id)),
      db
        .select({ recipeId: favoriteRecipes.recipeId })
        .from(favoriteRecipes)
        .where(eq(favoriteRecipes.userId, auth.userId)),
      auth.householdId ? fridgeService.listActive(auth.householdId) : Promise.resolve([]),
      loadCatalogIngredients(),
    ]);

    const usableFridge = fridge.filter((f) => f.daysLeft >= 0);
    const favSet = new Set(favs.map((f) => f.recipeId));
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
        const requiredIngs = ings.filter((i) => !i.isOptional);
        const scoreIngs = requiredIngs.length > 0 ? requiredIngs : ings;
        const matchedCount = scoreIngs.filter((i) =>
          usableFridge.some((f) =>
            ingredientsMatch(
              { ingredientId: i.ingredientId, name: i.displayName },
              { ingredientId: f.ingredientId, name: f.itemName },
              aliasIndex
            )
          )
        ).length;

        return {
          ...r,
          ingredients: ings,
          isFavorite: favSet.has(r.id),
          isPopular: popularIds.has(r.id),
          matchedCount,
          matchRatio:
            scoreIngs.length > 0 ? Number((matchedCount / scoreIngs.length).toFixed(2)) : 0,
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
      const { catalogIngredients } = await loadCatalogIngredients(tx);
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
        body.ingredients.map((ing) => {
          const displayName = ing.displayName.trim();
          return {
            recipeId: recipe.id,
            ingredientId: resolveIngredientId(displayName, ing.ingredientId, catalogIngredients),
            displayName,
            quantity: String(ing.quantity),
            unitId: ing.unitId,
            isOptional: ing.isOptional,
          };
        })
      );

      return recipe;
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
