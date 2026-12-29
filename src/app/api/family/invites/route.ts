import crypto from "node:crypto";
import { db } from "@/db";
import { householdInvites } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

export async function POST() {
  try {
    const auth = await requireHousehold();
    if (auth.householdRole !== "owner" && auth.role !== "admin") {
      throw new AppError(403, "FORBIDDEN", "Chỉ chủ hộ mới có thể tạo mã mời.");
    }

    const code = crypto.randomBytes(4).toString("hex").toUpperCase();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [invite] = await db
      .insert(householdInvites)
      .values({
        householdId: auth.householdId,
        code,
        expiresAt,
        createdBy: auth.userId,
      })
      .returning();

    return jsonOk(invite, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
