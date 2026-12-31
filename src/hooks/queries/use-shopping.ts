import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { MoveDraft, ShoppingItem, ShoppingListSummary } from "@/components/shopping/types";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export interface ShoppingListDetail {
  id: string;
  title: string;
  periodType: string;
  targetDate: string;
  isShared: boolean;
  createdBy?: string;
  items: ShoppingItem[];
}

export interface CreatedShoppingList {
  id: string;
  title: string;
  periodType: string;
  targetDate: string;
  isShared: boolean;
  createdBy: string;
}

export interface ShoppingListCreateInput {
  title: string;
  periodType: "daily" | "weekly";
  targetDate: string;
  isShared: boolean;
}

export interface ShoppingListUpdateInput {
  id: string;
  title?: string;
  periodType?: "daily" | "weekly";
  isShared?: boolean;
}

export interface ShoppingItemCreateInput {
  listId: string;
  itemName: string;
  quantity: number;
  categoryId: string;
  unitId: string;
  note?: string;
}

export interface ShoppingItemUpdateInput {
  itemName?: string;
  quantity?: number;
  categoryId?: string;
  unitId?: string;
  note?: string | null;
  isPurchased?: boolean;
  assignedTo?: string | null;
}

export interface ShoppingItemUpdateVariables {
  listId: string;
  itemId: string;
  patch: ShoppingItemUpdateInput;
}

export interface MoveToFridgeItemInput {
  itemId: string;
  expiryDate: string;
  storageLocation: MoveDraft["storageLocation"];
}

export interface AddMissingListItemInput {
  ingredientId?: string | null;
  itemName: string;
  quantity: number;
  unitId?: string;
  unitCode?: string;
  categoryId?: string;
  note?: string | null;
}

export interface AddMissingToShoppingListInput {
  targetListId: string | null;
  newListTitle?: string;
  periodType?: "daily" | "weekly";
  items: AddMissingListItemInput[];
}

export interface AddMissingToShoppingListResult {
  createdNew?: boolean;
  mergedCount?: number;
  addedCount?: number;
  itemsAdded?: number;
  list?: { id: string; title: string };
}

export const shoppingApi = {
  createList: (input: ShoppingListCreateInput) =>
    apiFetch<CreatedShoppingList>("/api/shopping-lists", { method: "POST", json: input }),

  updateList: ({ id, ...patch }: ShoppingListUpdateInput) =>
    apiFetch<CreatedShoppingList>(`/api/shopping-lists/${id}`, {
      method: "PATCH",
      json: patch,
    }),

  deleteList: (id: string) =>
    apiFetch<{ deletedId: string }>(`/api/shopping-lists/${id}`, { method: "DELETE" }),

  addItem: ({ listId, ...input }: ShoppingItemCreateInput) =>
    apiFetch<{ id: string; merged?: boolean }>(`/api/shopping-lists/${listId}/items`, {
      method: "POST",
      json: input,
    }),

  updateItem: ({ listId, itemId, patch }: ShoppingItemUpdateVariables) =>
    apiFetch<unknown>(`/api/shopping-lists/${listId}/items/${itemId}`, {
      method: "PATCH",
      json: patch,
    }),

  deleteItem: ({ listId, itemId }: { listId: string; itemId: string }) =>
    apiFetch<{ deletedId: string }>(`/api/shopping-lists/${listId}/items/${itemId}`, {
      method: "DELETE",
    }),

  moveToFridge: ({ listId, items }: { listId: string; items: MoveToFridgeItemInput[] }) =>
    apiFetch<{ movedCount: number }>(`/api/shopping-lists/${listId}/move-to-fridge`, {
      method: "POST",
      json: { items },
    }),
};

interface ShoppingSnapshot {
  detail: ShoppingListDetail | undefined;
  lists: ShoppingListSummary[] | undefined;
}

async function snapshotShopping(
  queryClient: QueryClient,
  listId: string
): Promise<ShoppingSnapshot> {
  await Promise.all([
    queryClient.cancelQueries({ queryKey: queryKeys.shopping.detail(listId) }),
    queryClient.cancelQueries({ queryKey: queryKeys.shopping.lists() }),
  ]);
  return {
    detail: queryClient.getQueryData<ShoppingListDetail>(queryKeys.shopping.detail(listId)),
    lists: queryClient.getQueryData<ShoppingListSummary[]>(queryKeys.shopping.lists()),
  };
}

function restoreShopping(
  queryClient: QueryClient,
  listId: string,
  snapshot: ShoppingSnapshot | undefined
) {
  if (!snapshot) return;
  if (snapshot.detail !== undefined) {
    queryClient.setQueryData(queryKeys.shopping.detail(listId), snapshot.detail);
  }
  if (snapshot.lists !== undefined) {
    queryClient.setQueryData(queryKeys.shopping.lists(), snapshot.lists);
  }
}

export function useShoppingListsQuery(
  options: { enabled?: boolean; refetchInterval?: number | false } = {}
) {
  return useQuery({
    queryKey: queryKeys.shopping.lists(),
    queryFn: ({ signal }) => apiFetch<ShoppingListSummary[]>("/api/shopping-lists", { signal }),
    enabled: options.enabled ?? true,
    refetchInterval: options.refetchInterval,
  });
}

export function useShoppingListDetailQuery(
  listId: string | null,
  refetchInterval?: number | false
) {
  return useQuery({
    queryKey: queryKeys.shopping.detail(listId ?? "none"),
    queryFn: ({ signal }) => {
      if (!listId) throw new Error("Thiếu mã danh sách mua sắm.");
      return apiFetch<ShoppingListDetail>(`/api/shopping-lists/${listId}`, { signal });
    },
    enabled: Boolean(listId),
    refetchInterval: listId ? refetchInterval : false,
  });
}

/**
 * Duy trì một kết nối SSE duy nhất cho household và đánh dấu cache shopping là stale
 * mỗi khi có thay đổi từ thành viên khác. Khi mất kết nối, các query dùng
 * `refetchInterval` để fallback polling.
 */
export function useShoppingRealtime(enabled = true) {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const hasConnectedRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }

    const source = new EventSource("/api/shopping-lists/events");
    source.onopen = () => {
      setConnected(true);
      // Khi kết nối lại sau gián đoạn, đồng bộ bù các sự kiện có thể đã bị lỡ.
      if (hasConnectedRef.current) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.shopping.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() });
      }
      hasConnectedRef.current = true;
    };
    source.onmessage = (event) => {
      try {
        JSON.parse(event.data);
      } catch {
        return; // Bỏ qua heartbeat/dữ liệu không hợp lệ
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.shopping.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() });
    };
    source.onerror = () => {
      setConnected(false);
      // Nếu server trả 204/không hỗ trợ SSE (vd Vercel serverless), đóng hẳn tránh rò listener.
      if (source.readyState === EventSource.CLOSED) {
        source.close();
      }
    };

    return () => {
      setConnected(false);
      source.close();
    };
  }, [enabled, queryClient]);

  return connected;
}

export function useCreateShoppingListMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: shoppingApi.createList,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
  });
}

export function useUpdateShoppingListMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: shoppingApi.updateList,
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.detail(variables.id) }),
      ]),
  });
}

export function useToggleShoppingListShareMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isShared }: { id: string; isShared: boolean }) =>
      shoppingApi.updateList({ id, isShared }),
    onMutate: async ({ id, isShared }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.shopping.lists() });
      const previous = queryClient.getQueryData<ShoppingListSummary[]>(queryKeys.shopping.lists());
      queryClient.setQueryData<ShoppingListSummary[]>(queryKeys.shopping.lists(), (old) =>
        old?.map((list) => (list.id === id ? { ...list, isShared } : list))
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.shopping.lists(), context.previous);
      }
    },
    onSettled: (_data, _error, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.detail(variables.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}

export function useDeleteShoppingListMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: shoppingApi.deleteList,
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.shopping.detail(id), exact: true });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]);
    },
  });
}

export function useAddShoppingListItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: shoppingApi.addItem,
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.detail(variables.listId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}

export function useUpdateShoppingItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: shoppingApi.updateItem,
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.detail(variables.listId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}

export function useTogglePurchasedMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      listId,
      itemId,
      isPurchased,
    }: {
      listId: string;
      itemId: string;
      isPurchased: boolean;
    }) => shoppingApi.updateItem({ listId, itemId, patch: { isPurchased } }),
    onMutate: async ({ listId, itemId, isPurchased }) => {
      const snapshot = await snapshotShopping(queryClient, listId);
      queryClient.setQueryData<ShoppingListDetail>(queryKeys.shopping.detail(listId), (old) =>
        old
          ? {
              ...old,
              items: old.items.map((item) =>
                item.id === itemId ? { ...item, isPurchased } : item
              ),
            }
          : old
      );
      queryClient.setQueryData<ShoppingListSummary[]>(queryKeys.shopping.lists(), (old) =>
        old?.map((list) =>
          list.id === listId
            ? {
                ...list,
                purchasedCount: Math.max(0, list.purchasedCount + (isPurchased ? 1 : -1)),
              }
            : list
        )
      );
      return snapshot;
    },
    onError: (_error, variables, snapshot) => {
      restoreShopping(queryClient, variables.listId, snapshot);
    },
    onSettled: (_data, _error, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.detail(variables.listId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}

export function useAssignShoppingItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      listId,
      itemId,
      assignedTo,
    }: {
      listId: string;
      itemId: string;
      assignedTo: string | null;
      assignedToName: string | null;
    }) => shoppingApi.updateItem({ listId, itemId, patch: { assignedTo } }),
    onMutate: async ({ listId, itemId, assignedTo, assignedToName }) => {
      const snapshot = await snapshotShopping(queryClient, listId);
      queryClient.setQueryData<ShoppingListDetail>(queryKeys.shopping.detail(listId), (old) =>
        old
          ? {
              ...old,
              items: old.items.map((item) =>
                item.id === itemId ? { ...item, assignedTo, assignedToName } : item
              ),
            }
          : old
      );
      return snapshot;
    },
    onError: (_error, variables, snapshot) => {
      restoreShopping(queryClient, variables.listId, snapshot);
    },
    onSettled: (_data, _error, variables) =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.shopping.detail(variables.listId),
      }),
  });
}

export function useDeleteShoppingItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ listId, item }: { listId: string; item: ShoppingItem }) =>
      shoppingApi.deleteItem({ listId, itemId: item.id }),
    onMutate: async ({ listId, item }) => {
      const snapshot = await snapshotShopping(queryClient, listId);
      queryClient.setQueryData<ShoppingListDetail>(queryKeys.shopping.detail(listId), (old) =>
        old ? { ...old, items: old.items.filter((existing) => existing.id !== item.id) } : old
      );
      queryClient.setQueryData<ShoppingListSummary[]>(queryKeys.shopping.lists(), (old) =>
        old?.map((list) =>
          list.id === listId
            ? {
                ...list,
                totalItems: Math.max(0, list.totalItems - 1),
                purchasedCount: Math.max(0, list.purchasedCount - (item.isPurchased ? 1 : 0)),
              }
            : list
        )
      );
      return snapshot;
    },
    onError: (_error, variables, snapshot) => {
      restoreShopping(queryClient, variables.listId, snapshot);
    },
    onSettled: (_data, _error, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.detail(variables.listId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}

export function useMoveToFridgeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: shoppingApi.moveToFridge,
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.detail(variables.listId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.fridge.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.notifications() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}

export function useAddMissingToShoppingListMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AddMissingToShoppingListInput) =>
      apiFetch<AddMissingToShoppingListResult>("/api/shopping-lists/add-missing", {
        method: "POST",
        json: input,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.shopping.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navBadges() }),
      ]),
  });
}
