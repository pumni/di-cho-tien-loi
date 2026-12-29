import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

const prefSchema = z.object({
  favoriteCuisines: z.array(z.string().min(1).max(60)).max(10).default(["Việt Nam"]),
  allergies: z.array(z.string().min(1).max(60)).max(20).default([]),
  dietType: z.string().min(1).max(50).default("balanced"),
  defaultServings: z.number().int().min(1).max(20).default(2),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const [pref] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, user.userId))
      .limit(1);

    return jsonOk(
      pref ?? {
        userId: user.userId,
        favoriteCuisines: ["Việt Nam"],
        allergies: [],
        dietType: "balanced",
        defaultServings: 2,
      }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const body = prefSchema.parse(await req.json());

    const [updated] = await db
      .insert(userPreferences)
      .values({
        userId: user.userId,
        favoriteCuisines: body.favoriteCuisines,
        allergies: body.allergies,
        dietType: body.dietType,
        defaultServings: body.defaultServings,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          favoriteCuisines: body.favoriteCuisines,
          allergies: body.allergies,
          dietType: body.dietType,
          defaultServings: body.defaultServings,
          updatedAt: new Date(),
        },
      })
      .returning();

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
