import { normalizeText } from "@/lib/utils";

export interface CatalogIngredientRef {
  id: string;
  normalizedName: string;
  categoryId: string;
  aliases: string[];
}

export interface CatalogCategoryRef {
  id: string;
  slug: string;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesTerm(haystack: string, term: string): boolean {
  if (!haystack || !term) return false;
  if (term.length <= 3) {
    return new RegExp(`(?:^|\\s)${escapeRegExp(term)}(?:\\s|$)`).test(haystack);
  }
  return haystack.includes(term);
}

/**
 * Suggest a sensible default storage zone based on food category slug.
 */
export function suggestStorageLocation(
  categorySlug?: string | null
): "cooler" | "freezer" | "pantry" {
  switch (categorySlug) {
    case "gia-vi":
    case "do-kho-tinh-bot":
      return "pantry";
    case "thuy-hai-san":
      return "freezer";
    default:
      return "cooler";
  }
}

/**
 * Pick a sensible fallback category when an ingredient has no catalog match.
 * Prefers "khac" or "do-kho-tinh-bot" before falling back to the first category.
 */
export function pickFallbackCategory<T extends CatalogCategoryRef>(categories: T[]): T | null {
  if (categories.length === 0) return null;
  return (
    categories.find((c) => c.slug === "khac") ??
    categories.find((c) => c.slug === "do-kho-tinh-bot") ??
    categories[0] ??
    null
  );
}

/**
 * Resolve the best categoryId (and matched ingredientId) for an ingredient name.
 * Order:
 * 1. Exact ingredientId match
 * 2. Exact normalizedName / alias match
 * 3. Longest partial/word-boundary match on normalizedName or aliases
 * 4. Fallback categoryId
 */
export function resolveIngredientCategory(
  itemName: string,
  ingredientId: string | null | undefined,
  catalogIngredients: CatalogIngredientRef[],
  fallbackCategoryId: string
): { ingredientId: string | null; categoryId: string } {
  if (ingredientId) {
    const byId = catalogIngredients.find((ing) => ing.id === ingredientId);
    if (byId) {
      return { ingredientId: byId.id, categoryId: byId.categoryId };
    }
  }

  const target = normalizeText(itemName);
  if (!target) {
    return { ingredientId: ingredientId ?? null, categoryId: fallbackCategoryId };
  }

  // Exact match on normalizedName or alias
  for (const ing of catalogIngredients) {
    if (ing.normalizedName === target) {
      return { ingredientId: ing.id, categoryId: ing.categoryId };
    }
    if (ing.aliases.some((alias) => normalizeText(alias) === target)) {
      return { ingredientId: ing.id, categoryId: ing.categoryId };
    }
  }

  // Longest substring / word-boundary match
  const candidates: Array<{ ing: CatalogIngredientRef; term: string }> = [];
  for (const ing of catalogIngredients) {
    if (ing.normalizedName) {
      candidates.push({ ing, term: ing.normalizedName });
    }
    for (const alias of ing.aliases) {
      const aliasNorm = normalizeText(alias);
      if (aliasNorm) {
        candidates.push({ ing, term: aliasNorm });
      }
    }
  }
  candidates.sort((a, b) => b.term.length - a.term.length);

  for (const { ing, term } of candidates) {
    if (matchesTerm(target, term) || matchesTerm(term, target)) {
      return { ingredientId: ing.id, categoryId: ing.categoryId };
    }
  }

  return { ingredientId: ingredientId ?? null, categoryId: fallbackCategoryId };
}
