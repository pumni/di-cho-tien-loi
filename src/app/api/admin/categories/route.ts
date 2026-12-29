import { asc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { foodCategories } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { normalizeText } from "@/lib/utils";

const createCatSchema = z.object({
  name: z.string().min(2).max(80),
  storageTip: z.string().min(4).max(400),
  defaultShelfLifeDays: z.coerce.number().int().min(1).max(365).default(7),
});

export async function GET() {
  try {
    await requireAdmin();
    const rows = await db
      .select()
      .from(foodCategories)
      .orderBy(asc(foodCategories.name));
    return jsonOk(rows);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = createCatSchema.parse(await req.json());
    const slug = normalizeText(body.name).replace(/\s+/g, "-");

    const [created] = await db
      .insert(foodCategories)
      .values({
        name: body.name.trim(),
        slug,
        storageTip: body.storageTip.trim(),
        defaultShelfLifeDays: body.defaultShelfLifeDays,
      })
      .returning();

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
