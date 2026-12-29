import { Coffee, Cookie, Moon, Sun } from "lucide-react";
import { addDaysISO } from "@/lib/utils";

export interface MealEntry {
  id: string;
  mealDate: string;
  mealSlot: string;
  servings: number;
  isCooked: boolean;
  recipeId: string;
  recipeTitle: string;
  prepMinutes: number;
  missingCount?: number;
  hasExpiring?: boolean;
}

export interface MealPlan {
  id: string;
  startDate: string;
  endDate: string;
  entries: MealEntry[];
}

export interface RecipeOption {
  id: string;
  title: string;
  description: string;
  prepMinutes: number;
  matchedCount: number;
  matchRatio: number;
  ingredients: Array<{ displayName: string }>;
}

export interface MissingItem {
  name: string;
  requiredQty: number;
  inFridgeQty: number;
  missingQty: number;
  unitLabel: string;
}

export interface CookPreview {
  entryId: string;
  recipeTitle: string;
  servings: number;
  deductions: Array<{
    fridgeItemId: string;
    itemName: string;
    expiryDate: string;
    deductQty: number;
    currentQty: number;
    unitLabel: string;
  }>;
  expiredWarnings?: Array<{
    fridgeItemId: string;
    itemName: string;
    expiryDate: string;
    daysExpired: number;
    quantity: number;
    unitLabel: string;
  }>;
}

export const MEAL_SLOTS = [
  {
    key: "breakfast",
    label: "Bữa sáng",
    icon: Coffee,
    tone: "text-muted-foreground bg-surface-sunken",
  },
  { key: "lunch", label: "Bữa trưa", icon: Sun, tone: "text-muted-foreground bg-surface-sunken" },
  { key: "dinner", label: "Bữa tối", icon: Moon, tone: "text-muted-foreground bg-surface-sunken" },
  { key: "snack", label: "Bữa phụ", icon: Cookie, tone: "text-muted-foreground bg-surface-sunken" },
] as const;

export const mealSlotLabelMap: Record<string, string> = {
  breakfast: "Bữa sáng",
  lunch: "Bữa trưa",
  dinner: "Bữa tối",
  snack: "Bữa phụ",
};

const weekdayShort = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const weekdayLong = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

export function getMealDateRange(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  let cursor = startDate;
  for (let i = 0; i < 14; i++) {
    result.push(cursor);
    if (cursor >= endDate) break;
    cursor = addDaysISO(cursor, 1);
  }
  return result;
}

export function getMealWeekdayLabel(iso: string, short = false) {
  const d = new Date(`${iso}T00:00:00`);
  const dayIdx = d.getDay();
  return short ? weekdayShort[dayIdx] : weekdayLong[dayIdx];
}
