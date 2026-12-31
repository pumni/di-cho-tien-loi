import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { getHouseholdProvidersOverview } from "@/modules/ai-config/service";
import { preferencesService } from "@/modules/preferences/service";
import SettingsClient from "./settings-client";

export default async function SettingsPage() {
  const auth = await requireAuth();

  const queryClient = await createServerQueryClient([
    {
      queryKey: queryKeys.preferences(),
      queryFn: () => preferencesService.getUserPreferences(auth.userId),
    },
    ...(auth.householdId
      ? [
          {
            queryKey: queryKeys.aiProviders(),
            queryFn: () =>
              getHouseholdProvidersOverview({
                ...auth,
                householdId: auth.householdId as string,
              }),
          },
        ]
      : []),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <SettingsClient />
    </HydrationBoundary>
  );
}
