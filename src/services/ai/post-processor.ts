import { z } from "zod";
import { type CatalogAliasIndex, ingredientsMatch } from "@/lib/ingredient-matcher";
import { UnitConverter } from "@/lib/units";
import { normalizeText } from "@/lib/utils";
import {
  type FridgeContextItem,
  type RawMealSuggestion,
  rawMealSuggestionSchema,
  type VerifiedMealSuggestion,
} from "./types";

const arraySchema = z.array(rawMealSuggestionSchema).min(1).max(6);

// Note: Avoid bare "ca" because diacritic-stripping maps "cà chua"/"cà rốt" to "ca chua"/"ca rot".
const ALLERGY_ALIASES: Record<string, string[]> = {
  "hai san": [
    "tom",
    "cua",
    "muc",
    "ngheu",
    "so",
    "hau",
    "oc",
    "ghe",
    "ca hoi",
    "ca thu",
    "ca loc",
    "ca basa",
    "ca ngu",
    "ca chep",
    "ca ro",
    "ca tram",
    "ca dieu hong",
    "ca trich",
    "ca nuc",
    "ca com",
    "hai san",
    "nuoc mam",
    "mam tom",
    "mam ruoc",
  ],
  "dong vat co vo": ["tom", "cua", "ghe", "ngheu", "so", "hau", "oc", "muc", "mam tom", "mam ruoc"],
  "dau phong": ["dau phong", "lac", "peanut", "bo dau phong"],
  sua: ["sua", "pho mai", "bo sua", "kem sua", "milk", "cheese", "butter", "yogurt"],
  trung: ["trung", "egg", "mayonnaise"],
  gluten: ["gluten", "bot mi", "mi y", "banh mi", "mi goi", "wheat"],
  "dau nanh": ["dau nanh", "dau hu", "dau phu", "nuoc tuong", "xi dau", "soy", "tofu"],
  "cac loai hat": ["hanh nhan", "oc cho", "hat dieu", "hat de", "almond", "walnut", "cashew"],
};

function expandAllergyTerms(rawAllergies: string[]): string[] {
  const terms = new Set<string>();
  for (const raw of rawAllergies) {
    const norm = normalizeText(raw);
    if (!norm) continue;
    terms.add(norm);
    const aliases = ALLERGY_ALIASES[norm];
    if (aliases) {
      for (const alias of aliases) {
        const aliasNorm = normalizeText(alias);
        if (aliasNorm) terms.add(aliasNorm);
      }
    }
  }
  return Array.from(terms);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTerm(haystack: string, term: string): boolean {
  if (!haystack || !term) return false;
  // Always use word-boundary matching so "ca ro" never false-matches "ca rot"
  const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(term)}(?:\\s|$)`);
  return pattern.test(haystack);
}

export function findMatchingAllergyTerms(haystacks: string[], allergies: string[]): string[] {
  const matched: string[] = [];
  for (const rawAllergy of allergies) {
    const terms = expandAllergyTerms([rawAllergy]);
    if (terms.some((term) => haystacks.some((h) => containsTerm(h, term)))) {
      matched.push(rawAllergy);
    }
  }
  return matched;
}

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

  filterAllergies(
    suggestions: VerifiedMealSuggestion[],
    allergies: string[]
  ): VerifiedMealSuggestion[] {
    const terms = expandAllergyTerms(allergies);

    if (terms.length === 0) return suggestions;

    return suggestions.filter((s) => {
      const haystacks = [
        normalizeText(s.title),
        normalizeText(s.description),
        ...s.allergenTags.map((t) => normalizeText(t)),
        ...s.availableIngredients.map((i) => normalizeText(i.name)),
        ...s.missingIngredients.map((i) => normalizeText(i.name)),
        ...s.steps.map((step) => normalizeText(step)),
      ];

      return !terms.some((allergen) => haystacks.some((h) => containsTerm(h, allergen)));
    });
  }
}
