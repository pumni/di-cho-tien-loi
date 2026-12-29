export interface AdminMetrics {
  totalUsers: number;
  totalFridgeItems: number;
  totalRecipes: number;
  aiCalls: { ai: number; fallback: number; cache: number };
  aiPerformance?: {
    totalCalls: number;
    avgLatencyMs: number;
    errorCount: number;
    successRate: number;
    recentErrors: Array<{
      id: string;
      source: string;
      providerLabel: string | null;
      providerModel: string | null;
      latencyMs: number;
      errorCode: string | null;
      createdAt: string;
    }>;
  };
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: "owner" | "member" | "admin";
  isActive: boolean;
}

export interface AdminCategory {
  id: string;
  name: string;
  storageTip: string;
  defaultShelfLifeDays: number;
}

export interface AdminUnitItem {
  id: string;
  code: string;
  label: string;
  dimension: "mass" | "volume" | "count";
}

export interface AdminUnitConversion {
  fromUnitId: string;
  toUnitId: string;
  fromCode: string;
  toCode: string;
  factor: number;
}

export interface AdminRecipeIngredient {
  displayName: string;
  quantity: string;
  unitLabel: string;
}

export interface AdminRecipe {
  id: string;
  title: string;
  description: string;
  instructions: string;
  prepMinutes: number;
  servings: number;
  cookCount: number;
  cuisineTags?: string[];
  allergenTags?: string[];
  isApproved: boolean;
  isSystem: boolean;
  createdBy?: string | null;
  creatorName?: string | null;
  creatorEmail?: string | null;
  createdAt?: string;
  ingredients?: AdminRecipeIngredient[];
}

export interface AdminIngredient {
  id: string;
  name: string;
  normalizedName: string;
  categoryId: string;
  categoryName: string;
  defaultUnitId: string;
  defaultUnitLabel: string;
  aliases: string[];
  isVerified: boolean;
}

export const DIMENSION_LABEL: Record<string, string> = {
  mass: "Khối lượng",
  volume: "Thể tích",
  count: "Đếm",
};
