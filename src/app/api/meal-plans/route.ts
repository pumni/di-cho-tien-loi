import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { addDaysISO, formatDateISO } from "@/lib/utils";
import { mealPlanService } from "@/modules/meal-plan/service";

const dateQuerySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD.");

const createPlanSchema = z.object({
  periodType: z.enum(["daily", "weekly"]).optional().default("weekly"),
  startDate: dateQuerySchema.optional(),
  endDate: dateQuerySchema.optional(),
});

export async function GET(req: Request) {
  try {
    const auth = await requireHousehold();
    const url = new URL(req.url);
    const periodType = url.searchParams.get("periodType") === "daily" ? "daily" : "weekly";
    const rawStart = url.searchParams.get("startDate");
    const rawEnd = url.searchParams.get("endDate");
    const startDate = rawStart ? dateQuerySchema.parse(rawStart) : formatDateISO(new Date());
    const endDate =
      periodType === "daily"
        ? startDate
        : rawEnd
          ? dateQuerySchema.parse(rawEnd)
          : addDaysISO(startDate, 6);

    const plan = await mealPlanService.getOrCreateWeeklyPlan(
      auth.householdId,
      auth.userId,
      startDate,
      endDate,
      periodType
    );
    return jsonOk(plan);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    const body = createPlanSchema.parse(await req.json().catch(() => ({})));
    const startDate = body.startDate ?? formatDateISO(new Date());
    const endDate =
      body.periodType === "daily" ? startDate : (body.endDate ?? addDaysISO(startDate, 6));

    const plan = await mealPlanService.getOrCreateWeeklyPlan(
      auth.householdId,
      auth.userId,
      startDate,
      endDate,
      body.periodType
    );
    return jsonOk(plan, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
