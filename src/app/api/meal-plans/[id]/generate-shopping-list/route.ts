import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { mealPlanService } from "@/modules/meal-plan/service";

export async function POST(
  _req: Request,
  context: RouteContext<"/api/meal-plans/[id]/generate-shopping-list">
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã kế hoạch bữa ăn");
    const result = await mealPlanService.generateShoppingListFromMissing(
      validId,
      auth.householdId,
      auth.userId
    );
    emitShoppingEvent(auth.householdId, "lists_changed", result.list.id);
    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
