import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { householdMembers, households, userPreferences, users } from "@/db/schema";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

const registerSchema = z.object({
  email: z.email("Email không hợp lệ"),
  fullName: z.string().min(2, "Họ tên tối thiểu 2 ký tự").max(120),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(100),
  householdName: z.string().min(2).max(120).optional(),
});

export async function POST(req: Request) {
  try {
    const body = registerSchema.parse(await req.json());
    const email = body.email.toLowerCase().trim();

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      throw new AppError(409, "EMAIL_EXISTS", "Email này đã được đăng ký.");
    }

    const passwordHash = await hashPassword(body.password);

    const created = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email,
          fullName: body.fullName.trim(),
          passwordHash,
          role: "owner",
          isActive: true,
        })
        .returning({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
        });

      await tx.insert(userPreferences).values({ userId: user.id });

      const [household] = await tx
        .insert(households)
        .values({
          name: body.householdName?.trim() || `Gia đình ${user.fullName}`,
          ownerId: user.id,
        })
        .returning();

      await tx.insert(householdMembers).values({
        householdId: household.id,
        userId: user.id,
        role: "owner",
      });

      return { user, household };
    });

    await setSessionCookie(created.user.id, "owner", created.household.id);
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
