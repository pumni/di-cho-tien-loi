import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { mealPlanService } from "@/modules/meal-plan/service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const missing = await mealPlanService.computeMissingIngredients(
      id,
      auth.householdId
    );
    return jsonOk(missing);
  } catch (err) {
    return handleApiError(err);
  }
}
