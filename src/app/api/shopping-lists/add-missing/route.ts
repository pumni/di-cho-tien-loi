import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { shoppingService } from "@/modules/shopping/service";

const addMissingSchema = z.object({
  targetListId: z.uuid().nullable().optional(),
  newListTitle: z.string().min(2).max(140).optional(),
  periodType: z.enum(["daily", "weekly"]).optional().default("daily"),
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

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    const body = addMissingSchema.parse(await req.json());
    const result = await shoppingService.addMissingItemsToList({
      householdId: auth.householdId,
      userId: auth.userId,
      targetListId: body.targetListId,
      newListTitle: body.newListTitle,
      periodType: body.periodType,
      items: body.items,
    });
    emitShoppingEvent(
      auth.householdId,
      result.createdNew ? "lists_changed" : "list_updated",
      result.list.id
    );
    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
