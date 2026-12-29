import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { shoppingListItems, shoppingLists, units } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { loadCatalogIngredients, resolveIngredientId } from "@/lib/ingredient-lookup";
import { ingredientsMatch } from "@/lib/ingredient-matcher";
import { emitShoppingEvent } from "@/lib/shopping-events";
import { loadUnitConverter } from "@/lib/unit-loader";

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
    const trimmedName = body.itemName.trim();
    const incomingQty = Number(body.quantity);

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

    const result = await db.transaction(async (tx) => {
      const [{ catalogIngredients, aliasIndex }, converter, unitRows, existingItems] =
        await Promise.all([
          loadCatalogIngredients(tx),
          loadUnitConverter(tx),
          tx.select().from(units),
          tx
            .select({
              id: shoppingListItems.id,
              ingredientId: shoppingListItems.ingredientId,
              itemName: shoppingListItems.itemName,
              quantity: shoppingListItems.quantity,
              unitId: shoppingListItems.unitId,
              unitCode: units.code,
              note: shoppingListItems.note,
            })
            .from(shoppingListItems)
            .innerJoin(units, eq(shoppingListItems.unitId, units.id))
            .where(
              and(eq(shoppingListItems.listId, validId), eq(shoppingListItems.isPurchased, false))
            ),
        ]);

      const resolvedIngredientId = resolveIngredientId(
        trimmedName,
        body.ingredientId,
        catalogIngredients,
        body.categoryId
      );
      const targetUnit = unitRows.find((u) => u.id === body.unitId);
      if (!targetUnit) {
        throw new AppError(400, "INVALID_UNIT", "Đơn vị tính không hợp lệ.");
      }

      const matchRow = existingItems.find(
        (ex) =>
          ingredientsMatch(
            { ingredientId: resolvedIngredientId, name: trimmedName },
            { ingredientId: ex.ingredientId, name: ex.itemName },
            aliasIndex
          ) &&
          (ex.unitCode === targetUnit.code || converter.canConvert(targetUnit.code, ex.unitCode))
      );

      if (matchRow) {
        const delta =
          matchRow.unitCode === targetUnit.code
            ? incomingQty
            : converter.convert(incomingQty, targetUnit.code, matchRow.unitCode);
        const mergedQty = Number((Number(matchRow.quantity) + delta).toFixed(3));
        const nextNote = body.note?.trim()
          ? matchRow.note
            ? `${matchRow.note}; ${body.note.trim()}`
            : body.note.trim()
          : matchRow.note;

        const [updated] = await tx
          .update(shoppingListItems)
          .set({
            quantity: String(mergedQty),
            note: nextNote,
          })
          .where(eq(shoppingListItems.id, matchRow.id))
          .returning();

        return { item: updated, merged: true };
      }

      const [created] = await tx
        .insert(shoppingListItems)
        .values({
          listId: validId,
          ingredientId: resolvedIngredientId,
          itemName: trimmedName,
          categoryId: body.categoryId,
          quantity: String(Number(incomingQty.toFixed(3))),
          unitId: body.unitId,
          note: body.note?.trim() || null,
        })
        .returning();

      return { item: created, merged: false };
    });

    emitShoppingEvent(auth.householdId, "list_updated", validId);
    return jsonOk({ ...result.item, merged: result.merged }, result.merged ? 200 : 201);
  } catch (err) {
    return handleApiError(err);
  }
}
