import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { addDaysISO, formatDateISO } from "@/lib/utils";
import { mealPlanService } from "@/modules/meal-plan/service";

export async function GET(req: Request) {
  try {
    const auth = await requireHousehold();
    const url = new URL(req.url);
    const startDate = url.searchParams.get("startDate") ?? formatDateISO(new Date());
    const endDate = url.searchParams.get("endDate") ?? addDaysISO(startDate, 6);

    const plan = await mealPlanService.getOrCreateWeeklyPlan(
      auth.householdId,
      auth.userId,
      startDate,
      endDate
    );
    return jsonOk(plan);
  } catch (err) {
    return handleApiError(err);
  }
}
