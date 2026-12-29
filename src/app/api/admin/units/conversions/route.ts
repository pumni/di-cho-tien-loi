import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { unitConversions, units } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";
import { invalidateUnitConverterCache } from "@/lib/unit-loader";

const upsertConversionSchema = z.object({
  fromUnitId: z.uuid(),
  toUnitId: z.uuid(),
  factor: z.coerce.number().positive("Hệ số quy đổi phải lớn hơn 0"),
});

const deleteConversionSchema = z.object({
  fromUnitId: z.uuid(),
  toUnitId: z.uuid(),
});

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = upsertConversionSchema.parse(await req.json());

    if (body.fromUnitId === body.toUnitId) {
      throw new AppError(400, "SAME_UNIT", "Không thể tạo quy tắc quy đổi giữa cùng một đơn vị.");
    }

    const [fromUnit, toUnit] = await Promise.all([
      db.select().from(units).where(eq(units.id, body.fromUnitId)).limit(1),
      db.select().from(units).where(eq(units.id, body.toUnitId)).limit(1),
    ]);

    if (!fromUnit[0] || !toUnit[0]) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy đơn vị tính.");
    }

    if (fromUnit[0].dimension !== toUnit[0].dimension) {
      throw new AppError(
        400,
        "DIMENSION_MISMATCH",
        "Chỉ có thể quy đổi giữa hai đơn vị cùng nhóm đo lường."
      );
    }

    const factorStr = body.factor.toFixed(6);

    const [saved] = await db
      .insert(unitConversions)
      .values({
        fromUnitId: body.fromUnitId,
        toUnitId: body.toUnitId,
        factor: factorStr,
      })
      .onConflictDoUpdate({
        target: [unitConversions.fromUnitId, unitConversions.toUnitId],
        set: { factor: factorStr },
      })
      .returning();

    invalidateUnitConverterCache();
    return jsonOk(
      {
        ...saved,
        fromCode: fromUnit[0].code,
        toCode: toUnit[0].code,
        factor: Number(saved.factor),
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const fromQuery = url.searchParams.get("fromUnitId");
    const toQuery = url.searchParams.get("toUnitId");

    const raw =
      fromQuery && toQuery
        ? { fromUnitId: fromQuery, toUnitId: toQuery }
        : await req.json().catch(() => ({}));

    const body = deleteConversionSchema.parse(raw);

    const [deleted] = await db
      .delete(unitConversions)
      .where(
        and(
          eq(unitConversions.fromUnitId, body.fromUnitId),
          eq(unitConversions.toUnitId, body.toUnitId)
        )
      )
      .returning();

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy quy tắc quy đổi.");
    }

    invalidateUnitConverterCache();
    return jsonOk(deleted);
  } catch (err) {
    return handleApiError(err);
  }
}
