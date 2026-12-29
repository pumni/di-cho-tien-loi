import { eq, gt, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { householdInvites, householdMembers } from "@/db/schema";
import { requireAuth, setSessionCookie } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";

const joinSchema = z.object({
  code: z.string().min(4).max(16),
});

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    const body = joinSchema.parse(await req.json());
    const code = body.code.trim().toUpperCase();

    const [invite] = await db
      .select()
      .from(householdInvites)
      .where(
        and(
          eq(householdInvites.code, code),
          gt(householdInvites.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!invite) {
      throw new AppError(404, "INVALID_INVITE", "Mã mời không tồn tại hoặc đã hết hạn.");
    }

    await db
      .insert(householdMembers)
      .values({
        householdId: invite.householdId,
        userId: auth.userId,
        role: "member",
      })
      .onConflictDoNothing();

    await setSessionCookie(auth.userId, auth.role, invite.householdId);

    return jsonOk({ joinedHouseholdId: invite.householdId });
  } catch (err) {
    return handleApiError(err);
  }
}
