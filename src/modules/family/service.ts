import { eq } from "drizzle-orm";
import { db } from "@/db";
import { householdInvites, householdMembers, households, users } from "@/db/schema";

export const familyService = {
  async getOverview(householdId: string) {
    const [[household], members, invites] = await Promise.all([
      db.select().from(households).where(eq(households.id, householdId)).limit(1),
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
        .where(eq(householdMembers.householdId, householdId)),
      db.select().from(householdInvites).where(eq(householdInvites.householdId, householdId)),
    ]);

    return { household: household ?? null, members, invites };
  },
};
