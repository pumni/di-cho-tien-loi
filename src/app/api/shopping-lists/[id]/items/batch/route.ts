import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { shoppingService } from "@/modules/shopping/service";

const batchSchema = z.object({
  items: z
    .array(
      z.object({
        ingredientId: z.uuid().nullable().optional(),
        itemName: z.string().min(1).max(140),
        quantity: z.coerce.number().positive(),
        unitId: z.uuid().optional(),
        unitCode: z.string().min(1).max(20).optional(),
        categoryId: z.uuid().optional(),
        note: z.string().max(255).nullable().optional(),
      })
    )
    .min(1)
    .max(100),
});

export async function POST(
  req: Request,
  context: RouteContext<"/api/shopping-lists/[id]/items/batch">
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh sách mua sắm");
    const body = batchSchema.parse(await req.json());

    const result = await shoppingService.addItemsBatch(
      validId,
      auth.householdId,
      auth.userId,
      body.items
    );
    emitShoppingEvent(auth.householdId, "list_updated", validId);
    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
