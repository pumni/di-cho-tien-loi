/**
 * Query key factory tập trung cho toàn bộ client cache.
 * Mọi invalidate/refetch nên dùng các key này để tránh gõ tay chuỗi rời rạc.
 */
export const queryKeys = {
  me: () => ["me"] as const,
  navBadges: () => ["nav-badges"] as const,
  catalog: () => ["catalog"] as const,
  family: () => ["family"] as const,
  preferences: () => ["preferences"] as const,
  aiProviders: () => ["ai-providers"] as const,
  aiContext: () => ["ai", "context"] as const,
  notifications: () => ["notifications"] as const,
  reports: {
    all: () => ["reports"] as const,
    summary: (range: string) => ["reports", "summary", range] as const,
  },
  shopping: {
    all: () => ["shopping"] as const,
    lists: () => ["shopping", "lists"] as const,
    detail: (listId: string) => ["shopping", "detail", listId] as const,
  },
  fridge: {
    all: () => ["fridge"] as const,
    list: (filters: Record<string, string>) => ["fridge", "list", filters] as const,
  },
  recipes: {
    all: () => ["recipes"] as const,
    list: (filters: Record<string, string>) => ["recipes", "list", filters] as const,
    fridgeCheck: (recipeId: string, servings: number) =>
      ["recipes", "fridge-check", recipeId, servings] as const,
    cookPreview: (recipeId: string, servings: number) =>
      ["recipes", "cook-preview", recipeId, servings] as const,
  },
  mealPlans: {
    all: () => ["meal-plans"] as const,
    range: (startDate: string, endDate: string) =>
      ["meal-plans", "range", startDate, endDate] as const,
    missingIngredients: (planId: string, startDate: string, endDate: string) =>
      ["meal-plans", "missing", planId, startDate, endDate] as const,
    cookPreview: (entryId: string) => ["meal-plans", "cook-preview", entryId] as const,
  },
  admin: {
    all: () => ["admin"] as const,
    metrics: () => ["admin", "metrics"] as const,
    users: () => ["admin", "users"] as const,
    categories: () => ["admin", "categories"] as const,
    units: () => ["admin", "units"] as const,
    ingredients: () => ["admin", "ingredients"] as const,
  },
};
