import { db } from "@/db";
import { ingredients } from "@/db/schema";
import { type CatalogIngredientRef, resolveIngredientCategory } from "@/lib/catalog";
import { buildCatalogAliasIndex, type CatalogAliasIndex } from "@/lib/ingredient-matcher";

export type CatalogDbExecutor = Pick<typeof db, "select">;

export async function loadCatalogIngredients(executor: CatalogDbExecutor = db): Promise<{
  catalogIngredients: CatalogIngredientRef[];
  aliasIndex: CatalogAliasIndex;
}> {
  const catalogIngredients = await executor
    .select({
      id: ingredients.id,
      normalizedName: ingredients.normalizedName,
      categoryId: ingredients.categoryId,
      aliases: ingredients.aliases,
    })
    .from(ingredients);

  return {
    catalogIngredients,
    aliasIndex: buildCatalogAliasIndex(catalogIngredients),
  };
}

/**
 * Resolve canonical ingredientId from an explicit ID or free-text item name.
 * Preserves the caller's chosen categoryId when already provided.
 */
export function resolveIngredientId(
  itemName: string,
  explicitIngredientId: string | null | undefined,
  catalogIngredients: CatalogIngredientRef[],
  fallbackCategoryId = ""
): string | null {
  return resolveIngredientCategory(
    itemName,
    explicitIngredientId,
    catalogIngredients,
    fallbackCategoryId
  ).ingredientId;
}
