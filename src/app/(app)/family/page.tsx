import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { familyService } from "@/modules/family/service";
import FamilyClient from "./family-client";

export default async function FamilyPage() {
  const auth = await requireAuth();

  const queryClient = await createServerQueryClient(
    auth.householdId
      ? [
          {
            queryKey: queryKeys.family(),
            queryFn: () => familyService.getOverview(auth.householdId as string),
          },
        ]
      : []
  );

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FamilyClient />
    </HydrationBoundary>
  );
}
