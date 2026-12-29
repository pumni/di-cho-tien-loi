import { z } from "zod";
import { normalizeText } from "@/lib/utils";
import { UnitConverter } from "@/lib/units";
import {
  rawMealSuggestionSchema,
  type FridgeContextItem,
  type RawMealSuggestion,
  type VerifiedMealSuggestion,
} from "./types";

const arraySchema = z.array(rawMealSuggestionSchema).min(1).max(6);

export class RecommendationPostProcessor {
  constructor(private readonly converter: UnitConverter = new UnitConverter()) {}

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
    return arraySchema.parse(parsed);
  }

  matchWithFridge(
    suggestions: RawMealSuggestion[],
    fridgeItems: FridgeContextItem[]
  ): VerifiedMealSuggestion[] {
    return suggestions.map((s) => {
      const availableIngredients: VerifiedMealSuggestion["availableIngredients"] = [];
      const missingIngredients: VerifiedMealSuggestion["missingIngredients"] = [];
      const expiringUsed = new Set<string>();

      for (const req of s.ingredients) {
        const reqNorm = normalizeText(req.name);
        const match = fridgeItems.find(
          (f) =>
            f.normalizedName === reqNorm ||
            f.normalizedName.includes(reqNorm) ||
            reqNorm.includes(f.normalizedName)
        );

        if (!match) {
          missingIngredients.push({
            name: req.name,
            quantity: req.quantity,
            unitCode: req.unitCode,
          });
          continue;
        }

        let inFridgeQtyInReqUnit = match.quantity;
        let comparable = true;

        if (match.unitCode !== req.unitCode) {
          if (this.converter.canConvert(match.unitCode, req.unitCode)) {
            inFridgeQtyInReqUnit = this.converter.convert(
              match.quantity,
              match.unitCode,
              req.unitCode
            );
          } else {
            comparable = false;
          }
        }

        if (!comparable || inFridgeQtyInReqUnit >= req.quantity) {
          availableIngredients.push({
            name: req.name,
            required: `${req.quantity} ${req.unitCode}`,
            inFridge: `${match.quantity} ${match.unitCode}`,
            isExpiringSoon: match.isExpiringSoon,
          });
          if (match.isExpiringSoon) expiringUsed.add(match.itemName);
        } else {
          const deficit = Number((req.quantity - inFridgeQtyInReqUnit).toFixed(2));
          availableIngredients.push({
            name: req.name,
            required: `${req.quantity} ${req.unitCode}`,
            inFridge: `${match.quantity} ${match.unitCode}`,
            isExpiringSoon: match.isExpiringSoon,
          });
          missingIngredients.push({
            name: req.name,
            quantity: deficit,
            unitCode: req.unitCode,
          });
          if (match.isExpiringSoon) expiringUsed.add(match.itemName);
        }
      }

      const matchRatio =
        s.ingredients.length > 0
          ? Number(
              (
                (s.ingredients.length -
                  missingIngredients.filter((m) =>
                    !availableIngredients.some((a) => a.name === m.name)
                  ).length) /
                s.ingredients.length
              ).toFixed(2)
            )
          : 0;

      return {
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

  filterAllergies(
    suggestions: VerifiedMealSuggestion[],
    allergies: string[]
  ): VerifiedMealSuggestion[] {
    const normalizedAllergies = allergies
      .map((a) => normalizeText(a))
      .filter((a) => a.length > 0);

    if (normalizedAllergies.length === 0) return suggestions;

    return suggestions.filter((s) => {
      const haystacks = [
        normalizeText(s.title),
        ...s.allergenTags.map((t) => normalizeText(t)),
        ...s.availableIngredients.map((i) => normalizeText(i.name)),
        ...s.missingIngredients.map((i) => normalizeText(i.name)),
      ];

      return !normalizedAllergies.some((allergen) =>
        haystacks.some((h) => h.includes(allergen))
      );
    });
  }
}
