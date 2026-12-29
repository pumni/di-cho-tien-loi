import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

const patchUserSchema = z.object({
  id: z.uuid(),
  role: z.enum(["owner", "member", "admin"]).optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    return jsonOk(rows);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireAdmin();
    const body = patchUserSchema.parse(await req.json());
    const updates: Record<string, unknown> = {};
    if (body.role !== undefined) updates.role = body.role;
    if (body.isActive !== undefined) updates.isActive = body.isActive;

    if (Object.keys(updates).length === 0) {
      throw new AppError(400, "EMPTY_UPDATE", "Không có thông tin nào để cập nhật.");
    }

    if (body.id === auth.userId) {
      if (body.isActive === false) {
        throw new AppError(
          400,
          "CANNOT_DISABLE_SELF",
          "Bạn không thể tự khóa tài khoản quản trị của chính mình."
        );
      }
      if (body.role !== undefined && body.role !== "admin") {
        throw new AppError(
          400,
          "CANNOT_DEMOTE_SELF",
          "Bạn không thể tự hạ quyền quản trị của chính mình."
        );
      }
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, body.id))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
      });

    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy người dùng.");
    }

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
