import { asc } from "drizzle-orm";
import { db } from "@/db";
import { foodCategories, units } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function GET() {
  try {
    await requireAuth();
    const [categories, unitRows] = await Promise.all([
      db.select().from(foodCategories).orderBy(asc(foodCategories.name)),
      db.select().from(units).orderBy(asc(units.label)),
    ]);
    return jsonOk({ categories, units: unitRows });
  } catch (err) {
    return handleApiError(err);
  }
}
