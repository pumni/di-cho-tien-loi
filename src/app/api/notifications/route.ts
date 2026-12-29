import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { fridgeService } from "@/modules/fridge/service";

export async function GET() {
  try {
    const auth = await requireHousehold();
    await fridgeService.syncExpiryNotifications(auth.householdId);
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.householdId, auth.householdId))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return jsonOk(rows);
  } catch (err) {
    return handleApiError(err);
  }
}
