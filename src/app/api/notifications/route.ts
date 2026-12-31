import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { fridgeItems, notifications } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { fridgeService } from "@/modules/fridge/service";

export async function GET() {
  try {
    const auth = await requireHousehold();
    await fridgeService.syncExpiryNotifications(auth.householdId, { minIntervalMs: 60_000 });
    const rows = await db
      .select({
        id: notifications.id,
        householdId: notifications.householdId,
        userId: notifications.userId,
        type: notifications.type,
        title: notifications.title,
        message: notifications.message,
        refFridgeItemId: notifications.refFridgeItemId,
        refItemName: fridgeItems.itemName,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .leftJoin(fridgeItems, eq(notifications.refFridgeItemId, fridgeItems.id))
      .where(eq(notifications.householdId, auth.householdId))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return jsonOk(rows);
  } catch (err) {
    return handleApiError(err);
  }
}
