import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { mealPlanEntries, mealPlans } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

const addEntrySchema = z.object({
  mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealSlot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  recipeId: z.string().uuid(),
  servings: z.coerce.number().int().min(1).max(20).default(2),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const body = addEntrySchema.parse(await req.json());

    const [plan] = await db
      .select({ id: mealPlans.id })
      .from(mealPlans)
      .where(and(eq(mealPlans.id, id), eq(mealPlans.householdId, auth.householdId)))
      .limit(1);

    if (!plan) throw new AppError(404, "NOT_FOUND", "Không tìm thấy kế hoạch bữa ăn.");

    const [created] = await db
      .insert(mealPlanEntries)
      .values({
        mealPlanId: id,
        mealDate: body.mealDate,
        mealSlot: body.mealSlot,
        recipeId: body.recipeId,
        servings: body.servings,
      })
      .returning();

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
