import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { CookPreview, MealEntry, MealPlan, MissingItem } from "@/components/meal-plan/types";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export interface AddMealEntryInput {
  planId: string;
  mealDate: string;
  mealSlot: string;
  recipeId: string;
  servings: number;
}

export interface UpdateMealEntryInput {
  entryId: string;
  mealDate?: string;
  mealSlot?: string;
  recipeId?: string;
  servings?: number;
}

export interface ScheduleRecipeInput {
  mealDate: string;
  mealSlot: string;
  recipeId: string;
  servings: number;
}

export interface GenerateShoppingListInput {
  planId: string;
  targetListId: string | null;
  startDate?: string;
  endDate?: string;
}

export interface GenerateShoppingListResult {
  createdNew?: boolean;
  mergedCount?: number;
  addedCount?: number;
  itemsAdded?: number;
  list?: { id: string; title: string };
}

export interface CookEntryResult {
  deductedCount: number;
  cookCount?: number;
}

function invalidateMealPlanData(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.all() });
}

function invalidateInventoryDependentData(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.fridge.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
  ]);
}

export function useMealPlanRangeQuery(
  startDate: string,
  endDate: string,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: queryKeys.mealPlans.range(startDate, endDate),
    queryFn: ({ signal }) =>
      apiFetch<MealPlan>(`/api/meal-plans?startDate=${startDate}&endDate=${endDate}`, { signal }),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}

export function useMissingIngredientsQuery(
  planId: string | null,
  startDate: string | null,
  endDate: string | null,
  enabled: boolean
) {
  return useQuery({
    queryKey: queryKeys.mealPlans.missingIngredients(
      planId ?? "none",
      startDate ?? "",
      endDate ?? ""
    ),
    queryFn: ({ signal }) =>
      apiFetch<MissingItem[]>(
        `/api/meal-plans/${planId}/missing-ingredients?startDate=${startDate}&endDate=${endDate}`,
        { signal }
      ),
    enabled: enabled && Boolean(planId && startDate && endDate),
    staleTime: 0,
  });
}

export function useMealCookPreviewQuery(entryId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.mealPlans.cookPreview(entryId ?? "none"),
    queryFn: ({ signal }) =>
      apiFetch<CookPreview>(`/api/meal-plans/entries/${entryId}/cook`, { signal }),
    enabled: enabled && Boolean(entryId),
    staleTime: 0,
  });
}

export function useAddMealEntryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ planId, ...payload }: AddMealEntryInput) =>
      apiFetch<MealEntry>(`/api/meal-plans/${planId}/entries`, {
        method: "POST",
        json: payload,
      }),
    onSuccess: () => invalidateMealPlanData(queryClient),
  });
}

export function useUpdateMealEntryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ entryId, ...patch }: UpdateMealEntryInput) =>
      apiFetch<MealEntry>(`/api/meal-plans/entries/${entryId}`, {
        method: "PATCH",
        json: patch,
      }),
    onSuccess: () => invalidateMealPlanData(queryClient),
  });
}

export function useDeleteMealEntryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (entryId: string) =>
      apiFetch<{ deletedId: string }>(`/api/meal-plans/entries/${entryId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidateMealPlanData(queryClient),
  });
}

export function useCookMealEntryMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (entryId: string) =>
      apiFetch<CookEntryResult>(`/api/meal-plans/entries/${entryId}/cook`, {
        method: "POST",
      }),
    onSuccess: () => invalidateInventoryDependentData(queryClient),
  });
}

export function useScheduleRecipeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ mealDate, mealSlot, recipeId, servings }: ScheduleRecipeInput) => {
      const plan = await apiFetch<MealPlan>(`/api/meal-plans?startDate=${mealDate}`);
      return apiFetch<MealEntry>(`/api/meal-plans/${plan.id}/entries`, {
        method: "POST",
        json: { mealDate, mealSlot, recipeId, servings },
      });
    },
    onSuccess: () => invalidateMealPlanData(queryClient),
  });
}

export function useGenerateShoppingListFromMissingMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ planId, ...payload }: GenerateShoppingListInput) =>
      apiFetch<GenerateShoppingListResult>(`/api/meal-plans/${planId}/generate-shopping-list`, {
        method: "POST",
        json: payload,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}
