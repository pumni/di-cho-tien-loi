import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { cookies } from "next/headers";
import type { ShoppingListSummary } from "@/components/shopping/types";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { SHOPPING_SELECTED_LIST_COOKIE } from "@/lib/shopping-selection";
import { catalogService } from "@/modules/catalog/service";
import { familyService } from "@/modules/family/service";
import { shoppingService } from "@/modules/shopping/service";
import ShoppingClient from "./shopping-client";

type ShoppingSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ShoppingPage({
  searchParams,
}: {
  searchParams: ShoppingSearchParams;
}) {
  const auth = await requireAuth();
  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);
  const listIdParam = typeof params.listId === "string" ? params.listId : null;
  const cookieListId = cookieStore.get(SHOPPING_SELECTED_LIST_COOKIE)?.value ?? null;
  const candidateListId = listIdParam ?? cookieListId;
  const listsKey = queryKeys.shopping.lists();

  const entries = [
    {
      queryKey: queryKeys.catalog(),
      queryFn: () => catalogService.getCatalog(),
    },
    ...(auth.householdId
      ? [
          {
            queryKey: queryKeys.family(),
            queryFn: () => familyService.getOverview(auth.householdId as string),
          },
          {
            queryKey: listsKey,
            queryFn: () => shoppingService.listByHousehold(auth.householdId as string, auth.userId),
          },
        ]
      : []),
    ...(candidateListId && auth.householdId
      ? [
          {
            queryKey: queryKeys.shopping.detail(candidateListId),
            queryFn: () =>
              shoppingService.getListDetail(
                candidateListId,
                auth.householdId as string,
                auth.userId
              ),
          },
        ]
      : []),
  ];

  const queryClient = await createServerQueryClient(entries);
  const lists = queryClient.getQueryData<ShoppingListSummary[]>(listsKey);
  const initialSelectedListId =
    lists && candidateListId && !lists.some((list) => list.id === candidateListId)
      ? null
      : candidateListId;

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ShoppingClient initialSelectedListId={initialSelectedListId} />
    </HydrationBoundary>
  );
}
