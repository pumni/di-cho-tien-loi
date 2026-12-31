import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { preferencesService } from "@/modules/preferences/service";
import { getAiContextPreview } from "@/services/ai/context";
import AiSuggestClient from "./ai-suggest-client";

export default async function AiSuggestPage() {
  const auth = await requireAuth();

  const queryClient = await createServerQueryClient([
    {
      queryKey: queryKeys.preferences(),
      queryFn: () => preferencesService.getUserPreferences(auth.userId),
    },
    ...(auth.householdId
      ? [
          {
            queryKey: queryKeys.aiContext(),
            queryFn: () => getAiContextPreview(auth.householdId as string, auth.userId),
          },
        ]
      : []),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AiSuggestClient />
    </HydrationBoundary>
  );
}
