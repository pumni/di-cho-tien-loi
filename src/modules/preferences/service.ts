import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";

export const preferencesService = {
  async getUserPreferences(userId: string) {
    const [pref] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    return (
      pref ?? {
        userId,
        favoriteCuisines: ["Việt Nam"],
        allergies: [],
        dietType: "balanced",
        defaultServings: 2,
      }
    );
  },
};
