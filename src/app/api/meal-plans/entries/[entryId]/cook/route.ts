import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { mealPlanService } from "@/modules/meal-plan/service";

export async function POST(
  _req: Request,
  context: { params: Promise<{ entryId: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { entryId } = await context.params;
    const result = await mealPlanService.markEntryCooked(
      entryId,
      auth.householdId,
      auth.userId
    );
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
