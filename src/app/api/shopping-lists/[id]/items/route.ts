import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { shoppingListItems, shoppingLists } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { loadCatalogIngredients, resolveIngredientId } from "@/lib/ingredient-lookup";
import { emitShoppingEvent } from "@/lib/shopping-events";

const addItemSchema = z.object({
  ingredientId: z.uuid().nullable().optional(),
  itemName: z.string().min(1).max(140),
  categoryId: z.uuid(),
  quantity: z.coerce.number().positive(),
  unitId: z.uuid(),
  note: z.string().max(255).optional(),
});

export async function POST(req: Request, context: RouteContext<"/api/shopping-lists/[id]/items">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã danh sách mua sắm");
    const body = addItemSchema.parse(await req.json());

    const [list] = await db
      .select({
        id: shoppingLists.id,
        isShared: shoppingLists.isShared,
        createdBy: shoppingLists.createdBy,
      })
      .from(shoppingLists)
      .where(and(eq(shoppingLists.id, validId), eq(shoppingLists.householdId, auth.householdId)))
      .limit(1);

    if (!list) throw new AppError(404, "NOT_FOUND", "Không tìm thấy danh sách.");
    if (!list.isShared && list.createdBy !== auth.userId) {
      throw new AppError(403, "FORBIDDEN", "Danh sách mua sắm này đang ở chế độ riêng tư.");
    }

    const { catalogIngredients } = await loadCatalogIngredients();
    const resolvedIngredientId = resolveIngredientId(
      body.itemName.trim(),
      body.ingredientId,
      catalogIngredients,
      body.categoryId
    );

    const [created] = await db
      .insert(shoppingListItems)
      .values({
        listId: validId,
        ingredientId: resolvedIngredientId,
        itemName: body.itemName.trim(),
        categoryId: body.categoryId,
        quantity: String(body.quantity),
        unitId: body.unitId,
        note: body.note?.trim() || null,
      })
      .returning();

    emitShoppingEvent(auth.householdId, "list_updated", validId);
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
