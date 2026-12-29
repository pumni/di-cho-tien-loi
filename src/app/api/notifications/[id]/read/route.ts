import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";

export async function PATCH(_req: Request, context: RouteContext<"/api/notifications/[id]/read">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã thông báo");

    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, validId), eq(notifications.householdId, auth.householdId)))
      .returning();

    if (!updated) throw new AppError(404, "NOT_FOUND", "Không tìm thấy thông báo.");
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
