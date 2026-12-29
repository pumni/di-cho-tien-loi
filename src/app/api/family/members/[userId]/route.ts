import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { householdMembers, households } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";

export async function DELETE(_req: Request, context: RouteContext<"/api/family/members/[userId]">) {
  try {
    const auth = await requireHousehold();
    const { userId } = await context.params;
    const validUserId = parseUuid(userId, "Mã thành viên");

    if (auth.householdRole !== "owner" && auth.role !== "admin") {
      throw new AppError(403, "FORBIDDEN", "Chỉ chủ hộ mới có quyền gỡ thành viên khỏi nhóm.");
    }

    const [household] = await db
      .select({ ownerId: households.ownerId })
      .from(households)
      .where(eq(households.id, auth.householdId))
      .limit(1);

    if (!household) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy nhóm gia đình.");
    }

    if (validUserId === household.ownerId) {
      throw new AppError(400, "CANNOT_REMOVE_OWNER", "Không thể gỡ chủ hộ khỏi nhóm gia đình.");
    }

    const [deleted] = await db
      .delete(householdMembers)
      .where(
        and(
          eq(householdMembers.householdId, auth.householdId),
          eq(householdMembers.userId, validUserId)
        )
      )
      .returning();

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy thành viên trong nhóm gia đình.");
    }

    return jsonOk({ removedUserId: validUserId });
  } catch (err) {
    return handleApiError(err);
  }
}
