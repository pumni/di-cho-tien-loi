import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { mealPlanService } from "@/modules/meal-plan/service";

export async function GET(
  _req: Request,
  context: RouteContext<"/api/meal-plans/[id]/missing-ingredients">
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã kế hoạch bữa ăn");
    const missing = await mealPlanService.computeMissingIngredients(validId, auth.householdId);
    return jsonOk(missing);
  } catch (err) {
    return handleApiError(err);
  }
}
