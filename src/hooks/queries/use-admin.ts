import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdminCategory,
  AdminIngredient,
  AdminMetrics,
  AdminRecipe,
  AdminUnitConversion,
  AdminUnitItem,
  AdminUser,
} from "@/components/admin/types";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export interface AdminUnitsData {
  units: AdminUnitItem[];
  conversions: AdminUnitConversion[];
}

function adminQueryDefaults(enabled: boolean) {
  return {
    enabled,
    retry: false as const,
  };
}

export function useAdminMetricsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.metrics(),
    queryFn: ({ signal }) => apiFetch<AdminMetrics>("/api/admin/metrics", { signal }),
    ...adminQueryDefaults(enabled),
  });
}

export function useAdminUsersQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.users(),
    queryFn: ({ signal }) => apiFetch<AdminUser[]>("/api/admin/users", { signal }),
    ...adminQueryDefaults(enabled),
  });
}

export function useAdminCategoriesQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.categories(),
    queryFn: ({ signal }) => apiFetch<AdminCategory[]>("/api/admin/categories", { signal }),
    ...adminQueryDefaults(enabled),
  });
}

export function useAdminUnitsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.units(),
    queryFn: ({ signal }) => apiFetch<AdminUnitsData>("/api/admin/units", { signal }),
    ...adminQueryDefaults(enabled),
  });
}

export function useAdminIngredientsQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.ingredients(),
    queryFn: ({ signal }) => apiFetch<AdminIngredient[]>("/api/admin/ingredients", { signal }),
    ...adminQueryDefaults(enabled),
  });
}

export function useAdminRecipesQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.recipes.list({ includeUnapproved: "true" }),
    queryFn: ({ signal }) =>
      apiFetch<AdminRecipe[]>("/api/recipes?includeUnapproved=true", { signal }),
    ...adminQueryDefaults(enabled),
  });
}

export function useInvalidateAdminData() {
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.all() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.catalog() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.fridge.all() }),
    ]).then(() => undefined);
}
