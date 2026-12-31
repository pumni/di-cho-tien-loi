import { asc } from "drizzle-orm";
import { db } from "@/db";
import { foodCategories, ingredients, units } from "@/db/schema";

export const catalogService = {
  async getCatalog() {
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

    return { categories, units: unitRows, ingredients: ingredientRows };
  },
};
