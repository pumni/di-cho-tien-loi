import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { mealPlanEntries, mealPlans } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";

const patchEntrySchema = z.object({
  mealDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD.")
    .optional(),
  mealSlot: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
  recipeId: z.uuid().optional(),
  servings: z.coerce.number().int().min(1).max(20).optional(),
});

export async function PATCH(
  req: Request,
  context: RouteContext<"/api/meal-plans/entries/[entryId]">
) {
  try {
    const auth = await requireHousehold();
    const { entryId } = await context.params;
    const validEntryId = parseUuid(entryId, "Mã bữa ăn");
    const body = patchEntrySchema.parse(await req.json());

    if (Object.keys(body).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    const [row] = await db
      .select({
        id: mealPlanEntries.id,
        isCooked: mealPlanEntries.isCooked,
        householdId: mealPlans.householdId,
      })
      .from(mealPlanEntries)
      .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
      .where(eq(mealPlanEntries.id, validEntryId))
      .limit(1);

    if (!row || row.householdId !== auth.householdId) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy bữa ăn trong thực đơn.");
    }

    if (row.isCooked) {
      throw new AppError(400, "ALREADY_COOKED", "Không thể chỉnh sửa bữa ăn đã nấu xong.");
    }

    const [updated] = await db
      .update(mealPlanEntries)
      .set(body)
      .where(eq(mealPlanEntries.id, validEntryId))
      .returning();

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: RouteContext<"/api/meal-plans/entries/[entryId]">
) {
  try {
    const auth = await requireHousehold();
    const { entryId } = await context.params;
    const validEntryId = parseUuid(entryId, "Mã bữa ăn");

    const [row] = await db
      .select({
        id: mealPlanEntries.id,
        isCooked: mealPlanEntries.isCooked,
        householdId: mealPlans.householdId,
      })
      .from(mealPlanEntries)
      .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
      .where(eq(mealPlanEntries.id, validEntryId))
      .limit(1);

    if (!row || row.householdId !== auth.householdId) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy bữa ăn trong thực đơn.");
    }

    if (row.isCooked) {
      throw new AppError(
        400,
        "ALREADY_COOKED",
        "Không thể xóa bữa ăn đã nấu xong để bảo toàn lịch sử tiêu thụ."
      );
    }

    await db.delete(mealPlanEntries).where(eq(mealPlanEntries.id, validEntryId));
    return jsonOk({ deletedId: validEntryId });
  } catch (err) {
    return handleApiError(err);
  }
}
