import { z } from "zod";
import { db } from "@/db";
import { shoppingLists } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { formatDateISO } from "@/lib/utils";
import { shoppingService } from "@/modules/shopping/service";

const createListSchema = z.object({
  title: z.string().min(2).max(140),
  periodType: z.enum(["daily", "weekly"]).default("daily"),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  isShared: z.boolean().default(true),
});

export async function GET() {
  try {
    const auth = await requireHousehold();
    const lists = await shoppingService.listByHousehold(auth.householdId, auth.userId);
    return jsonOk(lists);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    const body = createListSchema.parse(await req.json());

    const [created] = await db
      .insert(shoppingLists)
      .values({
        householdId: auth.householdId,
        title: body.title.trim(),
        periodType: body.periodType,
        targetDate: body.targetDate ?? formatDateISO(new Date()),
        isShared: body.isShared,
        createdBy: auth.userId,
      })
      .returning();

    emitShoppingEvent(auth.householdId, "lists_changed", created.id);
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
