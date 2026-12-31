import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { CookPreview } from "@/components/meal-plan/types";
import type { RecipeItem } from "@/components/recipes/types";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export interface RecipeFilters {
  q?: string;
  favoritesOnly?: boolean;
  popularOnly?: boolean;
  includeUnapproved?: boolean;
}

export function normalizeRecipeFilters(filters: RecipeFilters): Record<string, string> {
  const params: Record<string, string> = {};
  const q = filters.q?.trim();
  if (q) params.q = q;
  if (filters.favoritesOnly) params.favoritesOnly = "true";
  if (filters.popularOnly) params.popularOnly = "true";
  if (filters.includeUnapproved) params.includeUnapproved = "true";
  return params;
}

export interface RecipeFridgeCheckData {
  recipeId: string;
  servings: number;
  ingredients: Array<{
    ingredientId: string | null;
    displayName: string;
    requiredQty: number;
    unitId: string;
    unitCode: string;
    unitLabel: string;
    isOptional: boolean;
    inFridgeQty: number;
    inFridgeSummary: string | null;
    missingQty: number;
    isExpiringSoon: boolean;
    status: "enough" | "partial" | "unit_mismatch" | "missing";
  }>;
  missingItems: Array<{
    ingredientId: string | null;
    displayName: string;
    missingQty: number;
    unitId: string;
    unitCode: string;
    unitLabel: string;
  }>;
  expiredWarnings: Array<{
    fridgeItemId: string;
    itemName: string;
    expiryDate: string;
    daysExpired: number;
    quantity: number;
    unitLabel: string;
  }>;
  allergyConflicts: string[];
}

export interface RecipeIngredientInput {
  ingredientId?: string | null;
  displayName: string;
  quantity: number;
  unitId: string;
  isOptional?: boolean;
}

export interface CreateRecipeInput {
  title: string;
  description: string;
  instructions: string;
  prepMinutes: number;
  servings: number;
  cuisineTags: string[];
  allergenTags: string[];
  ingredients: RecipeIngredientInput[];
}

export interface UpdateRecipeInput {
  id: string;
  title?: string;
  description?: string;
  instructions?: string;
  prepMinutes?: number;
  servings?: number;
  cuisineTags?: string[];
  allergenTags?: string[];
  isApproved?: boolean;
  ingredients?: RecipeIngredientInput[];
}

function invalidateRecipeData(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.all() }),
  ]);
}

export function useRecipesQuery(filters: RecipeFilters = {}, options: { enabled?: boolean } = {}) {
  const params = normalizeRecipeFilters(filters);
  const queryString = new URLSearchParams(params).toString();

  return useQuery({
    queryKey: queryKeys.recipes.list(params),
    queryFn: ({ signal }) =>
      apiFetch<RecipeItem[]>(queryString ? `/api/recipes?${queryString}` : "/api/recipes", {
        signal,
      }),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}

export function useRecipeFridgeCheckQuery(
  recipeId: string | null,
  servings: number,
  enabled: boolean
) {
  return useQuery({
    queryKey: queryKeys.recipes.fridgeCheck(recipeId ?? "none", servings),
    queryFn: ({ signal }) =>
      apiFetch<RecipeFridgeCheckData>(
        `/api/recipes/${recipeId}/check-fridge?servings=${servings}`,
        { signal }
      ),
    enabled: enabled && Boolean(recipeId),
  });
}

export function useToggleFavoriteRecipeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ isFavorite: boolean }>(`/api/recipes/${id}/favorite`, { method: "POST" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.recipes.all() });
      const previous = queryClient.getQueriesData<RecipeItem[]>({
        queryKey: queryKeys.recipes.all(),
      });
      for (const [key, data] of previous) {
        if (!Array.isArray(data)) continue;
        queryClient.setQueryData<RecipeItem[]>(
          key,
          data.map((recipe) =>
            recipe.id === id ? { ...recipe, isFavorite: !recipe.isFavorite } : recipe
          )
        );
      }
      return { previous };
    },
    onError: (_error, _id, context) => {
      context?.previous.forEach(([key, data]) => {
        if (data !== undefined) queryClient.setQueryData(key, data);
      });
    },
    onSuccess: (data, id) => {
      queryClient.setQueriesData<RecipeItem[]>({ queryKey: queryKeys.recipes.all() }, (old) =>
        Array.isArray(old)
          ? old.map((recipe) =>
              recipe.id === id ? { ...recipe, isFavorite: data.isFavorite } : recipe
            )
          : old
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all() }),
  });
}

interface RecipeCookPreviewResponse {
  recipeId: string;
  recipeTitle: string;
  servings: number;
  deductions?: CookPreview["deductions"];
  expiredWarnings?: CookPreview["expiredWarnings"];
}

export interface CookRecipeResult {
  deductedCount: number;
  cookCount?: number;
}

export function useRecipeCookPreviewQuery(
  recipeId: string | null,
  servings: number,
  enabled: boolean
) {
  return useQuery({
    queryKey: queryKeys.recipes.cookPreview(recipeId ?? "none", servings),
    queryFn: async ({ signal }) => {
      const data = await apiFetch<RecipeCookPreviewResponse>(
        `/api/recipes/${recipeId}/cook?servings=${servings}`,
        { signal }
      );
      return {
        entryId: data.recipeId,
        recipeTitle: data.recipeTitle,
        servings: data.servings,
        deductions: data.deductions ?? [],
        expiredWarnings: data.expiredWarnings ?? [],
      } satisfies CookPreview;
    },
    enabled: enabled && Boolean(recipeId),
    staleTime: 0,
  });
}

export function useCookRecipeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ recipeId, servings }: { recipeId: string; servings: number }) =>
      apiFetch<CookRecipeResult>(`/api/recipes/${recipeId}/cook`, {
        method: "POST",
        json: { servings },
      }),
    onSuccess: () =>
      Promise.all([
        invalidateRecipeData(queryClient),
        queryClient.invalidateQueries({ queryKey: queryKeys.fridge.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.notifications() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}

export function useCreateRecipeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRecipeInput) =>
      apiFetch<{ id: string }>("/api/recipes", { method: "POST", json: input }),
    onSuccess: () => invalidateRecipeData(queryClient),
  });
}

export function useUpdateRecipeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...patch }: UpdateRecipeInput) =>
      apiFetch<unknown>(`/api/recipes/${id}`, { method: "PATCH", json: patch }),
    onSuccess: () => invalidateRecipeData(queryClient),
  });
}

export function useDeleteRecipeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ deletedId: string }>(`/api/recipes/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidateRecipeData(queryClient),
  });
}
