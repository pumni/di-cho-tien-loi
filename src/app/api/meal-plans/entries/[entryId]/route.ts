import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mealPlanEntries, mealPlans } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

export async function DELETE(
  _req: Request,
  context: RouteContext<"/api/meal-plans/entries/[entryId]">
) {
  try {
    const auth = await requireHousehold();
    const { entryId } = await context.params;

    const [row] = await db
      .select({
        id: mealPlanEntries.id,
        householdId: mealPlans.householdId,
      })
      .from(mealPlanEntries)
      .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
      .where(eq(mealPlanEntries.id, entryId))
      .limit(1);

    if (!row || row.householdId !== auth.householdId) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy bữa ăn trong thực đơn.");
    }

    await db.delete(mealPlanEntries).where(eq(mealPlanEntries.id, entryId));
    return jsonOk({ deletedId: entryId });
  } catch (err) {
    return handleApiError(err);
  }
}
