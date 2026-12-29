import { eq } from "drizzle-orm";
import { db } from "@/db";
import { recipeIngredients, recipes, units } from "@/db/schema";
import { normalizeText } from "@/lib/utils";
import type { IRecommendationStrategy, RawMealSuggestion, RecommendationContext } from "../types";

export class RuleBasedFallbackStrategy implements IRecommendationStrategy {
  readonly name = "fallback_rule_based" as const;

  async recommend(context: RecommendationContext): Promise<RawMealSuggestion[]> {
    const approvedRecipes = await db.select().from(recipes).where(eq(recipes.isApproved, true));

    if (approvedRecipes.length === 0) {
      return [];
    }

    const allIngs = await db
      .select({
        recipeId: recipeIngredients.recipeId,
        displayName: recipeIngredients.displayName,
        quantity: recipeIngredients.quantity,
        unitCode: units.code,
      })
      .from(recipeIngredients)
      .innerJoin(units, eq(recipeIngredients.unitId, units.id));

    const ingsByRecipe = new Map<string, typeof allIngs>();
    for (const row of allIngs) {
      const list = ingsByRecipe.get(row.recipeId) ?? [];
      list.push(row);
      ingsByRecipe.set(row.recipeId, list);
    }

    const scored = approvedRecipes
      .filter((r) => r.prepMinutes <= context.maxPrepMinutes + 15)
      .map((r) => {
        const reqs = ingsByRecipe.get(r.id) ?? [];
        let matched = 0;
        let expiringHits = 0;

        for (const req of reqs) {
          const norm = normalizeText(req.displayName);
          const f = context.fridgeItems.find(
            (item) =>
              item.normalizedName === norm ||
              item.normalizedName.includes(norm) ||
              norm.includes(item.normalizedName)
          );
          if (f) {
            matched += 1;
            if (f.isExpiringSoon) expiringHits += 1;
          }
        }

        const ratio = reqs.length > 0 ? matched / reqs.length : 0;
        let dietScore = 0;
        const diet = (context.dietType ?? "balanced").toLowerCase();
        const cuisineNorms = (r.cuisineTags ?? []).map((t) => normalizeText(t));
        const hasMeatOrSeafood = reqs.some((req) => {
          const n = normalizeText(req.displayName);
          return /\b(thit|bo|heo|lon|ga|suon|tom|ca|muc|cua|hai san)\b/.test(n);
        });
        if (diet === "vegetarian") {
          dietScore = cuisineNorms.includes("chay") ? 6 : hasMeatOrSeafood ? -100 : 0;
        } else if (diet === "eat-clean") {
          dietScore = cuisineNorms.includes("eat clean") ? 4 : 0;
        }
        const score = ratio * 10 + (context.prioritizeExpiring ? expiringHits * 4 : 0) + dietScore;

        return { recipe: r, reqs, score };
      })
      .filter((item) => item.score > -50)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    return scored.map(({ recipe, reqs }) => ({
      title: recipe.title,
      description: recipe.description,
      prepMinutes: recipe.prepMinutes,
      servings: context.servings || recipe.servings,
      ingredients: reqs.map((req) => ({
        name: req.displayName,
        quantity: Number(req.quantity),
        unitCode: req.unitCode,
      })),
      steps: recipe.instructions
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean),
      allergenTags: recipe.allergenTags,
    }));
  }
}
