import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { shoppingService } from "@/modules/shopping/service";

const moveSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.uuid(),
        expiryDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        storageLocation: z.enum(["cooler", "freezer", "pantry"]).optional(),
      })
    )
    .optional()
    .default([]),
});

export async function POST(
  req: Request,
  context: RouteContext<"/api/shopping-lists/[id]/move-to-fridge">
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh sách mua sắm");
    const body = moveSchema.parse(await req.json().catch(() => ({})));
    const result = await shoppingService.movePurchasedToFridge(
      validId,
      auth.householdId,
      auth.userId,
      body.items
    );
    emitShoppingEvent(auth.householdId, "list_updated", validId);
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
