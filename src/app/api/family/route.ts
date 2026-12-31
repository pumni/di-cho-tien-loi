import { eq } from "drizzle-orm";
import { db } from "@/db";
import { householdInvites, householdMembers, households, users } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function GET() {
  try {
    const auth = await requireHousehold();

    const [[household], members, invites] = await Promise.all([
      db.select().from(households).where(eq(households.id, auth.householdId)).limit(1),
      db
        .select({
          userId: users.id,
          fullName: users.fullName,
          email: users.email,
          role: householdMembers.role,
          joinedAt: householdMembers.joinedAt,
        })
        .from(householdMembers)
        .innerJoin(users, eq(householdMembers.userId, users.id))
        .where(eq(householdMembers.householdId, auth.householdId)),
      db.select().from(householdInvites).where(eq(householdInvites.householdId, auth.householdId)),
    ]);

    return jsonOk({ household, members, invites });
  } catch (err) {
    return handleApiError(err);
  }
}
