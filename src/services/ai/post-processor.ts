import { z } from "zod";
import { UnitConverter } from "@/lib/units";
import { normalizeText } from "@/lib/utils";
import {
  type FridgeContextItem,
  type RawMealSuggestion,
  rawMealSuggestionSchema,
  type VerifiedMealSuggestion,
} from "./types";

const arraySchema = z.array(rawMealSuggestionSchema).min(1).max(6);

const ALLERGY_ALIASES: Record<string, string[]> = {
  "hai san": [
    "tom",
    "cua",
    "muc",
    "ngheu",
    "so",
    "hau",
    "oc",
    "ghẹ",
    "ghe",
    "ca hoi",
    "ca thu",
    "hai san",
    "nuoc mam",
  ],
  "dong vat co vo": ["tom", "cua", "ghe", "ngheu", "so", "hau", "oc", "muc"],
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
  // Use word-boundary matching for short tokens (<= 3 chars, e.g., "ca", "oc", "so", "lac")
  if (term.length <= 3) {
    const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(term)}(?:\\s|$)`);
    return pattern.test(haystack);
  }
  return haystack.includes(term);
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
      let ratioSum = 0;

      for (const req of s.ingredients) {
        const reqNorm = normalizeText(req.name);
        const matches = fridgeItems
          .filter(
            (f) =>
              f.normalizedName === reqNorm ||
              f.normalizedName.includes(reqNorm) ||
              reqNorm.includes(f.normalizedName)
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

        if (!comparable || totalInReqUnit >= req.quantity) {
          availableIngredients.push({
            name: req.name,
            required: `${req.quantity} ${req.unitCode}`,
            inFridge: inFridgeSummary,
            isExpiringSoon: anyExpiring,
          });
          ratioSum += 1;
        } else {
          const deficit = Number((req.quantity - totalInReqUnit).toFixed(2));
          availableIngredients.push({
            name: req.name,
            required: `${req.quantity} ${req.unitCode}`,
            inFridge: inFridgeSummary,
            isExpiringSoon: anyExpiring,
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
      ];

      return !terms.some((allergen) => haystacks.some((h) => containsTerm(h, allergen)));
    });
  }
}
