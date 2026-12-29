import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { mealPlanService } from "@/modules/meal-plan/service";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD.");

const generateSchema = z.object({
  targetListId: z.uuid().nullable().optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
});

export async function POST(
  req: Request,
  context: RouteContext<"/api/meal-plans/[id]/generate-shopping-list">
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã kế hoạch bữa ăn");
    const body = generateSchema.parse(await req.json().catch(() => ({})));

    const result = await mealPlanService.generateShoppingListFromMissing(
      validId,
      auth.householdId,
      auth.userId,
      {
        targetListId: body.targetListId,
        startDate: body.startDate,
        endDate: body.endDate ?? body.startDate,
      }
    );
    emitShoppingEvent(
      auth.householdId,
      result.createdNew ? "lists_changed" : "list_updated",
      result.list.id
    );
    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
