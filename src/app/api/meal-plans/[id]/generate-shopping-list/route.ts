import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { mealPlanService } from "@/modules/meal-plan/service";

export async function POST(
  _req: Request,
  context: RouteContext<"/api/meal-plans/[id]/generate-shopping-list">
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const result = await mealPlanService.generateShoppingListFromMissing(
      id,
      auth.householdId,
      auth.userId
    );
    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
