import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FridgeItem } from "@/components/fridge/types";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export interface FridgeFilters {
  q?: string;
  expiryState?: string;
  categoryId?: string;
  location?: string;
}

export function normalizeFridgeFilters(filters: FridgeFilters): Record<string, string> {
  const params: Record<string, string> = {};
  const q = filters.q?.trim();
  if (q) params.q = q;
  if (filters.expiryState && filters.expiryState !== "all") {
    params.expiryState = filters.expiryState;
  }
  if (filters.categoryId && filters.categoryId !== "all") {
    params.categoryId = filters.categoryId;
  }
  if (filters.location && filters.location !== "all") {
    params.location = filters.location;
  }
  return params;
}

export interface CreateFridgeItemInput {
  ingredientId?: string | null;
  itemName: string;
  quantity: number;
  categoryId: string;
  unitId: string;
  storageLocation: string;
  expiryDate: string;
  purchasedDate?: string;
}

export interface UpdateFridgeItemInput {
  id: string;
  itemName?: string;
  quantity?: number;
  storageLocation?: string;
  expiryDate?: string;
  reason?: string;
}

export interface ConsumeFridgeItemInput {
  id: string;
  quantity: number;
  unitCode?: string;
  reason?: string;
}

export interface WasteFridgeItemInput {
  id: string;
  reason?: string;
}

function invalidateFridgeData(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.fridge.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
  ]);
}

export function useFridgeItemsQuery(
  filters: FridgeFilters = {},
  options: { enabled?: boolean } = {}
) {
  const params = normalizeFridgeFilters(filters);
  const queryString = new URLSearchParams(params).toString();

  return useQuery({
    queryKey: queryKeys.fridge.list(params),
    queryFn: ({ signal }) =>
      apiFetch<FridgeItem[]>(queryString ? `/api/fridge?${queryString}` : "/api/fridge", {
        signal,
      }),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}

export function useCreateFridgeItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateFridgeItemInput) =>
      apiFetch<{ id: string }>("/api/fridge", { method: "POST", json: input }),
    onSuccess: () => invalidateFridgeData(queryClient),
  });
}

export function useUpdateFridgeItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...patch }: UpdateFridgeItemInput) =>
      apiFetch<unknown>(`/api/fridge/${id}`, { method: "PATCH", json: patch }),
    onSuccess: () => invalidateFridgeData(queryClient),
  });
}

export function useDeleteFridgeItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ deletedId: string }>(`/api/fridge/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidateFridgeData(queryClient),
  });
}

export function useConsumeFridgeItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...payload }: ConsumeFridgeItemInput) =>
      apiFetch<unknown>(`/api/fridge/${id}/consume`, { method: "POST", json: payload }),
    onSuccess: () => invalidateFridgeData(queryClient),
  });
}

export function useWasteFridgeItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...payload }: WasteFridgeItemInput) =>
      apiFetch<unknown>(`/api/fridge/${id}/waste`, { method: "POST", json: payload }),
    onSuccess: () => invalidateFridgeData(queryClient),
  });
}
