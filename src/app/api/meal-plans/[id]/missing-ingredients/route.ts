import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { mealPlanService } from "@/modules/meal-plan/service";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD.");

export async function GET(
  req: Request,
  context: RouteContext<"/api/meal-plans/[id]/missing-ingredients">
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã kế hoạch bữa ăn");
    const url = new URL(req.url);
    const rawStart = url.searchParams.get("startDate");
    const rawEnd = url.searchParams.get("endDate");
    const startDate = rawStart ? dateSchema.parse(rawStart) : undefined;
    const endDate = rawEnd ? dateSchema.parse(rawEnd) : startDate;

    const missing = await mealPlanService.computeMissingIngredients(validId, auth.householdId, {
      startDate,
      endDate,
    });
    return jsonOk(missing);
  } catch (err) {
    return handleApiError(err);
  }
}
