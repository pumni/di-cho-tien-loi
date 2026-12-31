import { eq } from "drizzle-orm";
import { db } from "@/db";
import { recipeIngredients, recipes, units } from "@/db/schema";
import { loadCatalogIngredients } from "@/lib/ingredient-lookup";
import { ingredientsMatch } from "@/lib/ingredient-matcher";
import { normalizeText } from "@/lib/utils";
import { findAllergyConflicts } from "../allergies";
import { clampMaxSuggestions } from "../prompt-builder";
import type { RawMealSuggestion, RecommendationContext, RecommendationGenerator } from "../types";

const HIGH_CARB_PATTERN =
  /(?<![\p{L}\p{N}])(cơm|bún|mì|phở|bánh mì|khoai tây|miến)(?![\p{L}\p{N}])/u;
const MEAT_OR_SEAFOOD_PATTERN =
  /(?<![\p{L}\p{N}])(thịt|bò|heo|lợn|gà|vịt|sườn|giò|chả|tôm|cá|mực|cua|ghẹ|nghêu|sò|hàu|ốc|nước mắm|mắm tôm|hải sản)(?![\p{L}\p{N}])/u;
const HIGH_PROTEIN_PATTERN =
  /(?<![\p{L}\p{N}])(thịt|ức gà|bò|trứng|đậu hũ|đậu phụ|cá|tôm|sữa chua)(?![\p{L}\p{N}])/u;

export class RuleBasedFallbackStrategy implements RecommendationGenerator {
  async recommend(context: RecommendationContext): Promise<RawMealSuggestion[]> {
    const [approvedRecipes, allIngs, { aliasIndex }] = await Promise.all([
      db.select().from(recipes).where(eq(recipes.isApproved, true)),
      db
        .select({
          recipeId: recipeIngredients.recipeId,
          ingredientId: recipeIngredients.ingredientId,
          displayName: recipeIngredients.displayName,
          quantity: recipeIngredients.quantity,
          unitCode: units.code,
          isOptional: recipeIngredients.isOptional,
        })
        .from(recipeIngredients)
        .innerJoin(units, eq(recipeIngredients.unitId, units.id)),
      loadCatalogIngredients(),
    ]);

    if (approvedRecipes.length === 0) {
      return [];
    }

    const ingsByRecipe = new Map<string, typeof allIngs>();
    for (const row of allIngs) {
      const list = ingsByRecipe.get(row.recipeId) ?? [];
      list.push(row);
      ingsByRecipe.set(row.recipeId, list);
    }

    const diet = (context.dietType ?? "balanced").toLowerCase();
    const cuisineTarget = normalizeText(context.cuisinePreference ?? "");
    const maxSuggestions = clampMaxSuggestions(context.maxSuggestions);

    const scored = approvedRecipes
      .filter((r) => r.prepMinutes <= context.maxPrepMinutes + 15)
      // Lọc dị ứng trước khi cắt top 4 để không bị hụt gợi ý khi vẫn còn công thức an toàn trong DB.
      .filter((r) => {
        if (context.allergies.length === 0) return true;
        const reqs = ingsByRecipe.get(r.id) ?? [];
        const steps = r.instructions
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return (
          findAllergyConflicts(
            {
              title: r.title,
              description: r.description,
              allergenTags: r.allergenTags,
              ingredients: reqs.map((req) => req.displayName),
              steps,
            },
            context.allergies
          ).length === 0
        );
      })
      .map((r) => {
        const reqs = ingsByRecipe.get(r.id) ?? [];
        const coreReqs = reqs.filter((req) => !req.isOptional);
        const scoreReqs = coreReqs.length > 0 ? coreReqs : reqs;
        let matched = 0;
        let expiringHits = 0;

        for (const req of scoreReqs) {
          const f = context.fridgeItems.find((item) =>
            ingredientsMatch(
              { ingredientId: req.ingredientId, name: req.displayName },
              {
                ingredientId: item.ingredientId,
                name: item.itemName,
                normalizedName: item.normalizedName,
              },
              aliasIndex
            )
          );
          if (f) {
            matched += 1;
            if (f.isExpiringSoon) expiringHits += 1;
          }
        }

        const ratio = scoreReqs.length > 0 ? matched / scoreReqs.length : 0;
        const lowerIngNames = reqs.map((req) => req.displayName.toLowerCase());
        const lowerText = `${r.title} ${r.description} ${lowerIngNames.join(" ")}`.toLowerCase();
        const cuisineNorms = (r.cuisineTags ?? []).map((t) => normalizeText(t));

        const hasMeatOrSeafood = lowerIngNames.some((n) => MEAT_OR_SEAFOOD_PATTERN.test(n));
        const hasHighCarb = HIGH_CARB_PATTERN.test(lowerText);
        const hasHighProtein = lowerIngNames.some((n) => HIGH_PROTEIN_PATTERN.test(n));

        let dietScore = 0;
        if (diet === "vegetarian") {
          dietScore = cuisineNorms.includes("chay") ? 6 : hasMeatOrSeafood ? -100 : 0;
        } else if (diet === "eat-clean") {
          dietScore = cuisineNorms.includes("eat clean") ? 4 : 0;
        } else if (diet === "low-carb") {
          dietScore = hasHighCarb ? -5 : 2;
        } else if (diet === "high-protein") {
          dietScore = hasHighProtein ? 4 : 0;
        }

        const cuisineScore =
          cuisineTarget && cuisineNorms.some((tag) => tag.includes(cuisineTarget)) ? 3 : 0;
        const score =
          ratio * 10 +
          (context.prioritizeExpiring ? expiringHits * 4 : 0) +
          dietScore +
          cuisineScore;

        return { recipe: r, reqs, score };
      })
      .filter((item) => item.score > -50)
      .sort((a, b) => b.score - a.score)
      .slice(0, maxSuggestions);

    return scored.map(({ recipe, reqs }) => ({
      sourceRecipeId: recipe.id,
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
