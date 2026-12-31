import { z } from "zod";
import { db } from "@/db";
import { units } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { invalidateUnitConverterCache } from "@/lib/unit-loader";
import { normalizeText } from "@/lib/utils";
import { adminService } from "@/modules/admin/service";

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
    const data = await adminService.listUnits();
    return jsonOk(data);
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
