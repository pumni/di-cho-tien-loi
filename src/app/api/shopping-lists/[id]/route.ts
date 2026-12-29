import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { shoppingLists } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";
import { shoppingService } from "@/modules/shopping/service";

const patchSchema = z.object({
  title: z.string().min(2).max(140).optional(),
  isShared: z.boolean().optional(),
  periodType: z.enum(["daily", "weekly"]).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const detail = await shoppingService.getListDetail(id, auth.householdId);
    return jsonOk(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const [updated] = await db
      .update(shoppingLists)
      .set(body)
      .where(
        and(eq(shoppingLists.id, id), eq(shoppingLists.householdId, auth.householdId))
      )
      .returning();

    if (!updated) throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách.");
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;

    const [deleted] = await db
      .delete(shoppingLists)
      .where(
        and(eq(shoppingLists.id, id), eq(shoppingLists.householdId, auth.householdId))
      )
      .returning();

    if (!deleted) throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách.");
    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
