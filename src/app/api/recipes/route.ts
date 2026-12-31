import { z } from "zod";
import { db } from "@/db";
import { recipeIngredients, recipes } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { loadCatalogIngredients, resolveIngredientId } from "@/lib/ingredient-lookup";
import { recipeService } from "@/modules/recipes/service";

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
    const result = await recipeService.listForUser(auth, {
      q: url.searchParams.get("q") ?? undefined,
      favoritesOnly: url.searchParams.get("favoritesOnly") === "true",
      popularOnly: url.searchParams.get("popularOnly") === "true",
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
