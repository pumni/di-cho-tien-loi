import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { reportsService } from "@/modules/reports/service";
import ReportsClient from "./reports-client";

export default async function ReportsPage() {
  const auth = await requireAuth();

  const queryClient = await createServerQueryClient(
    auth.householdId
      ? [
          {
            queryKey: queryKeys.reports.summary("month"),
            queryFn: () => reportsService.getSummary(auth.householdId as string, "month"),
          },
        ]
      : []
  );

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ReportsClient />
    </HydrationBoundary>
  );
}
