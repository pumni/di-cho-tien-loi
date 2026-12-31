import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { QuantityBreakdown, WasteRateByDimension } from "@/lib/reports";

export interface SessionUser {
  userId: string;
  email: string;
  fullName: string;
  role: "owner" | "member" | "admin";
  householdId: string | null;
  householdRole: "owner" | "member" | null;
}

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  storageTip: string;
  defaultShelfLifeDays: number;
}

export interface CatalogUnit {
  id: string;
  code: string;
  label: string;
  dimension: string;
}

export interface CatalogIngredient {
  id: string;
  name: string;
  normalizedName: string;
  categoryId: string;
  defaultUnitId: string;
  aliases: string[];
}

export interface CatalogData {
  categories: CatalogCategory[];
  units: CatalogUnit[];
  ingredients: CatalogIngredient[];
}

export interface FamilyMember {
  userId: string;
  fullName: string;
  email: string;
  role: string;
  joinedAt: string;
}

export interface FamilyInvite {
  id: string;
  householdId: string;
  code: string;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
}

export interface FamilyHousehold {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
}

export interface FamilyData {
  household: FamilyHousehold | null;
  members: FamilyMember[];
  invites: FamilyInvite[];
}

export interface UserPreferences {
  userId?: string;
  favoriteCuisines: string[];
  allergies: string[];
  dietType: string;
  defaultServings: number;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  refItemName?: string | null;
  isRead: boolean;
  createdAt: string;
}

export type ReportRange = "week" | "month";

export interface ReportsSummary {
  range: string;
  totals: { purchase: number; consume: number; waste: number; adjust?: number };
  quantities?: {
    purchase: QuantityBreakdown;
    consume: QuantityBreakdown;
    waste: QuantityBreakdown;
  };
  wasteRate: number;
  wasteRateByDimension?: WasteRateByDimension;
  topWastedItems?: Array<{
    itemName: string;
    count: number;
    breakdown: QuantityBreakdown;
  }>;
  topRecipes?: Array<{
    id: string;
    title: string;
    cookCount: number;
    prepMinutes: number;
  }>;
  byCategory: Array<{
    category: string;
    purchase: number;
    consume: number;
    waste: number;
  }>;
  timeline: Array<{
    date: string;
    purchase: number;
    consume: number;
    waste: number;
  }>;
}

export interface UpdatePreferencesInput {
  favoriteCuisines: string[];
  allergies: string[];
  dietType: string;
  defaultServings: number;
}

export const catalogQueryOptions = queryOptions({
  queryKey: queryKeys.catalog(),
  queryFn: ({ signal }) => apiFetch<CatalogData>("/api/catalog", { signal }),
  staleTime: 5 * 60_000,
});

export function useCatalog() {
  return useQuery(catalogQueryOptions);
}

export const currentUserQueryOptions = queryOptions({
  queryKey: queryKeys.me(),
  queryFn: ({ signal }) => apiFetch<SessionUser | null>("/api/auth/me", { signal }),
  staleTime: 60_000,
});

export function useCurrentUser() {
  return useQuery(currentUserQueryOptions);
}

export interface NavBadges {
  expiringCount: number;
  unpurchasedCount: number;
}

export const navBadgesQueryOptions = queryOptions({
  queryKey: queryKeys.navBadges(),
  queryFn: ({ signal }) => apiFetch<NavBadges>("/api/nav-badges", { signal }),
  staleTime: 30_000,
});

export function useNavBadgesQuery() {
  return useQuery(navBadgesQueryOptions);
}

export const familyQueryOptions = queryOptions({
  queryKey: queryKeys.family(),
  queryFn: ({ signal }) => apiFetch<FamilyData>("/api/family", { signal }),
  staleTime: 60_000,
});

export function useFamily() {
  return useQuery(familyQueryOptions);
}

export const preferencesQueryOptions = queryOptions({
  queryKey: queryKeys.preferences(),
  queryFn: ({ signal }) => apiFetch<UserPreferences>("/api/profile/preferences", { signal }),
  staleTime: 60_000,
});

export function usePreferences() {
  return useQuery(preferencesQueryOptions);
}

export const notificationsQueryOptions = queryOptions({
  queryKey: queryKeys.notifications(),
  queryFn: ({ signal }) => apiFetch<NotificationItem[]>("/api/notifications", { signal }),
  staleTime: 30_000,
});

export function useNotificationsQuery() {
  return useQuery(notificationsQueryOptions);
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<unknown>(`/api/notifications/${id}/read`, { method: "PATCH" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications() });
      const previous = queryClient.getQueryData<NotificationItem[]>(queryKeys.notifications());
      queryClient.setQueryData<NotificationItem[]>(queryKeys.notifications(), (old) =>
        old?.map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.notifications(), context.previous);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications() }),
  });
}

export function useReportsSummaryQuery(range: ReportRange) {
  return useQuery({
    queryKey: queryKeys.reports.summary(range),
    queryFn: ({ signal }) =>
      apiFetch<ReportsSummary>(`/api/reports/summary?range=${range}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

export function useCreateFamilyInviteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiFetch<FamilyInvite>("/api/family/invites", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.family() }),
  });
}

export function useJoinFamilyMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (code: string) =>
      apiFetch<{ joinedHouseholdId: string }>("/api/family/join", {
        method: "POST",
        json: { code },
      }),
    // Chuyển hộ gia đình làm thay đổi toàn bộ dữ liệu theo household → làm mới tất cả cache.
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useRemoveFamilyMemberMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) =>
      apiFetch<{ removedUserId: string }>(`/api/family/members/${encodeURIComponent(userId)}`, {
        method: "DELETE",
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.family() }),
  });
}

export function useUpdatePreferencesMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdatePreferencesInput) =>
      apiFetch<UserPreferences>("/api/profile/preferences", { method: "PUT", json: input }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.preferences(), updated);
      return queryClient.invalidateQueries({ queryKey: queryKeys.preferences() });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (ids: string[]) =>
      Promise.all(
        ids.map((id) => apiFetch<unknown>(`/api/notifications/${id}/read`, { method: "PATCH" }))
      ),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications() });
      const previous = queryClient.getQueryData<NotificationItem[]>(queryKeys.notifications());
      queryClient.setQueryData<NotificationItem[]>(queryKeys.notifications(), (old) =>
        old?.map((item) => ({ ...item, isRead: true }))
      );
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.notifications(), context.previous);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications() }),
  });
}
