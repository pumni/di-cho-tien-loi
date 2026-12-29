import { asc } from "drizzle-orm";
import { db } from "@/db";
import { foodCategories, ingredients, units } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function GET() {
  try {
    await requireAuth();
    const [categories, unitRows, ingredientRows] = await Promise.all([
      db.select().from(foodCategories).orderBy(asc(foodCategories.name)),
      db.select().from(units).orderBy(asc(units.label)),
      db
        .select({
          id: ingredients.id,
          name: ingredients.name,
          normalizedName: ingredients.normalizedName,
          categoryId: ingredients.categoryId,
          defaultUnitId: ingredients.defaultUnitId,
          aliases: ingredients.aliases,
        })
        .from(ingredients)
        .orderBy(asc(ingredients.name)),
    ]);
    return jsonOk({ categories, units: unitRows, ingredients: ingredientRows });
  } catch (err) {
    return handleApiError(err);
  }
}
