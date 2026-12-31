import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { catalogService } from "@/modules/catalog/service";
import { fridgeService } from "@/modules/fridge/service";
import FridgeClient from "./fridge-client";

const VALID_EXPIRY_FILTERS = new Set(["all", "expiring", "expired", "fresh"]);

type FridgeSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function FridgePage({ searchParams }: { searchParams: FridgeSearchParams }) {
  const auth = await requireAuth();
  const params = await searchParams;
  const rawQ = typeof params.q === "string" ? params.q : "";
  const q = rawQ.trim();
  const rawExpiry = typeof params.expiryState === "string" ? params.expiryState : "all";
  const expiryState = VALID_EXPIRY_FILTERS.has(rawExpiry) ? rawExpiry : "all";

  const filters: Record<string, string> = {};
  if (q) filters.q = q;
  if (expiryState !== "all") filters.expiryState = expiryState;

  const queryClient = await createServerQueryClient([
    {
      queryKey: queryKeys.catalog(),
      queryFn: () => catalogService.getCatalog(),
    },
    ...(auth.householdId
      ? [
          {
            queryKey: queryKeys.fridge.list(filters),
            queryFn: () =>
              fridgeService.listActive(auth.householdId as string, {
                q: q || undefined,
                expiryState:
                  expiryState !== "all"
                    ? (expiryState as "expiring" | "expired" | "fresh")
                    : undefined,
              }),
          },
        ]
      : []),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FridgeClient />
    </HydrationBoundary>
  );
}
