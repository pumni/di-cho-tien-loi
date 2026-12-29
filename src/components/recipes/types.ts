export const ALLERGY_PRESETS = [
  "tôm",
  "cua",
  "hải sản",
  "đậu phộng",
  "sữa",
  "trứng",
  "gluten",
  "đậu nành",
];

export const CUISINE_PRESETS = ["Việt Nam", "Eat Clean", "Chay", "Nhật Bản", "Hàn Quốc", "Châu Á"];

export function parseRecipeList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function toggleRecipeToken(raw: string, token: string): string {
  const tokens = parseRecipeList(raw);
  const exists = tokens.some((t) => t.toLowerCase() === token.toLowerCase());
  const next = exists
    ? tokens.filter((t) => t.toLowerCase() !== token.toLowerCase())
    : [...tokens, token];
  return next.join(", ");
}

export interface RecipeItem {
  id: string;
  title: string;
  description: string;
  instructions: string;
  prepMinutes: number;
  servings: number;
  cookCount: number;
  cuisineTags?: string[];
  allergenTags: string[];
  isApproved: boolean;
  createdBy: string | null;
  isFavorite: boolean;
  isPopular?: boolean;
  matchedCount: number;
  matchRatio: number;
  ingredients: Array<{
    displayName: string;
    quantity: string;
    unitId: string;
    unitLabel: string;
  }>;
}

export interface RecipeUnitOption {
  id: string;
  code: string;
  label: string;
}

export interface RecipeUser {
  userId: string;
  role: string;
}

export interface IngredientDraft {
  id: string;
  displayName: string;
  quantity: string;
  unitId: string;
}
