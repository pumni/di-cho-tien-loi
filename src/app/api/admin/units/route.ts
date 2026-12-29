import { asc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { unitConversions, units } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { invalidateUnitConverterCache } from "@/lib/unit-loader";
import { normalizeText } from "@/lib/utils";

const createUnitSchema = z.object({
  code: z
    .string()
    .min(1, "Mã đơn vị không được trống")
    .max(20)
    .transform((v) => normalizeText(v).replace(/\s+/g, "_")),
  label: z.string().min(1, "Nhãn hiển thị không được trống").max(40),
  dimension: z.enum(["mass", "volume", "count"]).default("count"),
});

export async function GET() {
  try {
    await requireAdmin();
    const [unitRows, conversions] = await Promise.all([
      db.select().from(units).orderBy(asc(units.dimension), asc(units.label)),
      db.select().from(unitConversions),
    ]);

    const unitById = new Map(unitRows.map((u) => [u.id, u]));

    return jsonOk({
      units: unitRows,
      conversions: conversions.map((c) => ({
        fromUnitId: c.fromUnitId,
        toUnitId: c.toUnitId,
        fromCode: unitById.get(c.fromUnitId)?.code ?? "",
        toCode: unitById.get(c.toUnitId)?.code ?? "",
        factor: Number(c.factor),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = createUnitSchema.parse(await req.json());

    const [created] = await db
      .insert(units)
      .values({
        code: body.code,
        label: body.label.trim(),
        dimension: body.dimension,
      })
      .returning();

    invalidateUnitConverterCache();
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
