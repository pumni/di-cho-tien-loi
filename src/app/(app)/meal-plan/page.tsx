import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { addDaysISO, formatDateISO } from "@/lib/utils";
import { mealPlanService } from "@/modules/meal-plan/service";
import { recipeService } from "@/modules/recipes/service";
import MealPlanClient from "./meal-plan-client";

export default async function MealPlanPage() {
  const auth = await requireAuth();
  const todayISO = formatDateISO(new Date());
  const weekEnd = addDaysISO(todayISO, 6);

  const queryClient = await createServerQueryClient([
    {
      queryKey: queryKeys.recipes.list({}),
      queryFn: () => recipeService.listForUser(auth, {}),
    },
    ...(auth.householdId
      ? [
          {
            queryKey: queryKeys.mealPlans.range(todayISO, weekEnd),
            queryFn: () =>
              mealPlanService.getOrCreateWeeklyPlan(
                auth.householdId as string,
                auth.userId,
                todayISO,
                weekEnd,
                "weekly"
              ),
          },
        ]
      : []),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <MealPlanClient initialTodayISO={todayISO} />
    </HydrationBoundary>
  );
}
