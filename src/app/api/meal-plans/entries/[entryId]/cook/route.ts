import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { mealPlanService } from "@/modules/meal-plan/service";

export async function GET(
  _req: Request,
  context: RouteContext<"/api/meal-plans/entries/[entryId]/cook">
) {
  try {
    const auth = await requireHousehold();
    const { entryId } = await context.params;
    const validEntryId = parseUuid(entryId, "Mã bữa ăn");
    const preview = await mealPlanService.previewCookDeductions(validEntryId, auth.householdId);
    return jsonOk(preview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  _req: Request,
  context: RouteContext<"/api/meal-plans/entries/[entryId]/cook">
) {
  try {
    const auth = await requireHousehold();
    const { entryId } = await context.params;
    const validEntryId = parseUuid(entryId, "Mã bữa ăn");
    const result = await mealPlanService.markEntryCooked(
      validEntryId,
      auth.householdId,
      auth.userId
    );
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
