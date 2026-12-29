import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { foodCategories, ingredients, units } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { normalizeText } from "@/lib/utils";

const createIngredientSchema = z.object({
  name: z.string().min(1, "Tên nguyên liệu không được trống").max(120),
  categoryId: z.uuid(),
  defaultUnitId: z.uuid(),
  aliases: z.array(z.string().min(1).max(120)).optional().default([]),
  isVerified: z.boolean().optional().default(true),
});

export async function GET() {
  try {
    await requireAdmin();
    const rows = await db
      .select({
        id: ingredients.id,
        name: ingredients.name,
        normalizedName: ingredients.normalizedName,
        categoryId: ingredients.categoryId,
        categoryName: foodCategories.name,
        defaultUnitId: ingredients.defaultUnitId,
        defaultUnitLabel: units.label,
        aliases: ingredients.aliases,
        isVerified: ingredients.isVerified,
      })
      .from(ingredients)
      .innerJoin(foodCategories, eq(ingredients.categoryId, foodCategories.id))
      .innerJoin(units, eq(ingredients.defaultUnitId, units.id))
      .orderBy(asc(ingredients.name));

    return jsonOk(rows);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = createIngredientSchema.parse(await req.json());
    const name = body.name.trim();
    const normalizedName = normalizeText(name);
    const aliases = Array.from(new Set(body.aliases.map((a) => a.trim()).filter(Boolean)));

    const [created] = await db
      .insert(ingredients)
      .values({
        name,
        normalizedName,
        categoryId: body.categoryId,
        defaultUnitId: body.defaultUnitId,
        aliases,
        isVerified: body.isVerified,
      })
      .returning();

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
