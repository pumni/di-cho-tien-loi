import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { householdMembers, households, userPreferences, users } from "@/db/schema";
import { hashPassword, requireAdmin } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";

const createUserSchema = z.object({
  email: z.email("Email không hợp lệ"),
  fullName: z.string().min(2, "Họ tên tối thiểu 2 ký tự").max(120),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(100),
  role: z.enum(["owner", "member", "admin"]).default("owner"),
});

const patchUserSchema = z.object({
  id: z.uuid(),
  fullName: z.string().min(2, "Họ tên tối thiểu 2 ký tự").max(120).optional(),
  newPassword: z.string().min(8, "Mật khẩu mới tối thiểu 8 ký tự").max(100).optional(),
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

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = createUserSchema.parse(await req.json());
    const email = body.email.toLowerCase().trim();

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      throw new AppError(409, "EMAIL_EXISTS", "Email này đã tồn tại trong hệ thống.");
    }

    const passwordHash = await hashPassword(body.password);

    const created = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email,
          fullName: body.fullName.trim(),
          passwordHash,
          role: body.role,
          isActive: true,
        })
        .returning({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        });

      await tx.insert(userPreferences).values({ userId: user.id });

      if (body.role === "owner") {
        const [household] = await tx
          .insert(households)
          .values({
            name: `Gia đình ${user.fullName}`,
            ownerId: user.id,
          })
          .returning();

        await tx.insert(householdMembers).values({
          householdId: household.id,
          userId: user.id,
          role: "owner",
        });
      }

      return user;
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireAdmin();
    const body = patchUserSchema.parse(await req.json());
    const updates: Record<string, unknown> = {};
    if (body.fullName !== undefined) updates.fullName = body.fullName.trim();
    if (body.newPassword !== undefined) {
      updates.passwordHash = await hashPassword(body.newPassword);
    }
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

    const [updated] = await db.update(users).set(updates).where(eq(users.id, body.id)).returning({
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

export async function DELETE(req: Request) {
  try {
    const auth = await requireAdmin();
    const url = new URL(req.url);
    const idFromQuery = url.searchParams.get("id");
    let rawId = idFromQuery;
    if (!rawId) {
      const body = (await req.json().catch(() => ({}))) as { id?: string };
      rawId = body.id ?? null;
    }
    if (!rawId) {
      throw new AppError(400, "MISSING_ID", "Vui lòng cung cấp mã tài khoản cần xóa.");
    }
    const validId = parseUuid(rawId, "Mã người dùng");

    if (validId === auth.userId) {
      throw new AppError(
        400,
        "CANNOT_DELETE_SELF",
        "Bạn không thể tự xóa tài khoản quản trị của chính mình."
      );
    }

    const [deleted] = await db
      .delete(users)
      .where(eq(users.id, validId))
      .returning({ id: users.id });

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy người dùng.");
    }

    return jsonOk({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
