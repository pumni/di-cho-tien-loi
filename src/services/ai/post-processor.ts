import { z } from "zod";
import { type CatalogAliasIndex, ingredientsMatch } from "@/lib/ingredient-matcher";
import { UnitConverter } from "@/lib/units";
import { findAllergyConflicts } from "./allergies";
import {
  type FilteredMealSuggestion,
  type FridgeContextItem,
  type RawMealSuggestion,
  rawMealSuggestionSchema,
  type VerifiedMealSuggestion,
} from "./types";

const arraySchema = z.array(rawMealSuggestionSchema).min(1).max(6);

export class RecommendationPostProcessor {
  private readonly converter: UnitConverter;

  constructor(converter: UnitConverter = new UnitConverter()) {
    this.converter = converter;
  }

  validateSchema(raw: unknown): RawMealSuggestion[] {
    let parsed: unknown = raw;
    if (typeof raw === "string") {
      const cleaned = raw
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      parsed = JSON.parse(cleaned);
    }
    // Một số provider OpenAI-compatible chỉ trả JSON object (vd { "suggestions": [...] })
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      Array.isArray((parsed as { suggestions?: unknown }).suggestions)
    ) {
      parsed = (parsed as { suggestions: unknown[] }).suggestions;
    }
    return arraySchema.parse(parsed);
  }

  matchWithFridge(
    suggestions: RawMealSuggestion[],
    fridgeItems: FridgeContextItem[],
    catalogIndex?: CatalogAliasIndex
  ): VerifiedMealSuggestion[] {
    return suggestions.map((s) => {
      const availableIngredients: VerifiedMealSuggestion["availableIngredients"] = [];
      const missingIngredients: VerifiedMealSuggestion["missingIngredients"] = [];
      const expiringUsed = new Set<string>();
      let ratioSum = 0;

      for (const req of s.ingredients) {
        const matches = fridgeItems
          .filter((f) =>
            ingredientsMatch(
              { name: req.name },
              {
                ingredientId: f.ingredientId,
                name: f.itemName,
                normalizedName: f.normalizedName,
              },
              catalogIndex
            )
          )
          .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

        if (matches.length === 0) {
          missingIngredients.push({
            name: req.name,
            quantity: req.quantity,
            unitCode: req.unitCode,
          });
          continue;
        }

        let totalInReqUnit = 0;
        let comparable = true;
        let anyExpiring = false;
        const unitTotals = new Map<string, number>();

        for (const match of matches) {
          unitTotals.set(match.unitCode, (unitTotals.get(match.unitCode) ?? 0) + match.quantity);
          if (match.isExpiringSoon) {
            anyExpiring = true;
            expiringUsed.add(match.itemName);
          }

          if (match.unitCode === req.unitCode) {
            totalInReqUnit += match.quantity;
          } else if (this.converter.canConvert(match.unitCode, req.unitCode)) {
            totalInReqUnit += this.converter.convert(match.quantity, match.unitCode, req.unitCode);
          } else {
            comparable = false;
          }
        }

        const inFridgeSummary = Array.from(unitTotals.entries())
          .map(([code, qty]) => `${Number(qty.toFixed(2))} ${code}`)
          .join(" + ");

        if (!comparable) {
          // Do not falsely assume incompatible units (e.g. "1 qua" vs "500 g") satisfy 100% of requirement
          availableIngredients.push({
            name: req.name,
            required: `${req.quantity} ${req.unitCode}`,
            requiredQty: req.quantity,
            requiredUnitCode: req.unitCode,
            inFridge: inFridgeSummary,
            isExpiringSoon: anyExpiring,
            availabilityStatus: "unit_mismatch",
          });
          ratioSum += 0.5;
        } else if (totalInReqUnit >= req.quantity - 0.0001) {
          availableIngredients.push({
            name: req.name,
            required: `${req.quantity} ${req.unitCode}`,
            requiredQty: req.quantity,
            requiredUnitCode: req.unitCode,
            inFridge: inFridgeSummary,
            isExpiringSoon: anyExpiring,
            availabilityStatus: "enough",
          });
          ratioSum += 1;
        } else {
          const deficit = Number((req.quantity - totalInReqUnit).toFixed(2));
          availableIngredients.push({
            name: req.name,
            required: `${req.quantity} ${req.unitCode}`,
            requiredQty: req.quantity,
            requiredUnitCode: req.unitCode,
            inFridge: inFridgeSummary,
            isExpiringSoon: anyExpiring,
            availabilityStatus: "partial",
          });
          missingIngredients.push({
            name: req.name,
            quantity: deficit,
            unitCode: req.unitCode,
          });
          ratioSum += Math.max(0, Math.min(1, totalInReqUnit / req.quantity));
        }
      }

      const matchRatio =
        s.ingredients.length > 0 ? Number((ratioSum / s.ingredients.length).toFixed(2)) : 0;

      return {
        ...(s.sourceRecipeId ? { sourceRecipeId: s.sourceRecipeId } : {}),
        title: s.title,
        description: s.description,
        prepMinutes: s.prepMinutes,
        servings: s.servings,
        usesExpiringItems: Array.from(expiringUsed),
        availableIngredients,
        missingIngredients,
        matchRatio,
        steps: s.steps,
        allergenTags: s.allergenTags ?? [],
      };
    });
  }

  partitionByAllergies(
    suggestions: VerifiedMealSuggestion[],
    allergies: string[]
  ): { safe: VerifiedMealSuggestion[]; filtered: FilteredMealSuggestion[] } {
    if (allergies.length === 0) {
      return { safe: suggestions, filtered: [] };
    }

    const safe: VerifiedMealSuggestion[] = [];
    const filtered: FilteredMealSuggestion[] = [];

    for (const s of suggestions) {
      const conflicts = findAllergyConflicts(
        {
          title: s.title,
          description: s.description,
          allergenTags: s.allergenTags,
          ingredients: [
            ...s.availableIngredients.map((i) => i.name),
            ...s.missingIngredients.map((i) => i.name),
          ],
          steps: s.steps,
        },
        allergies
      );

      if (conflicts.length === 0) {
        safe.push(s);
        continue;
      }

      const matchedAllergies = Array.from(new Set(conflicts.map((c) => c.allergy)));
      const matchedTerms = Array.from(new Set(conflicts.map((c) => c.matchedTerm)));
      filtered.push({
        title: s.title,
        description: s.description,
        matchedAllergies,
        matchedTerms,
        reason: `Phát hiện "${matchedTerms.join(", ")}" (nhóm dị ứng: ${matchedAllergies.join(", ")})`,
      });
    }

    return { safe, filtered };
  }

  filterAllergies(
    suggestions: VerifiedMealSuggestion[],
    allergies: string[]
  ): VerifiedMealSuggestion[] {
    return this.partitionByAllergies(suggestions, allergies).safe;
  }
}
