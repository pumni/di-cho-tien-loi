import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { fridgeService } from "@/modules/fridge/service";
import { shoppingService } from "@/modules/shopping/service";

export async function GET() {
  try {
    const auth = await requireAuth();
    if (!auth.householdId) {
      return jsonOk({ expiringCount: 0, unpurchasedCount: 0 });
    }

    const [expiringCount, unpurchasedCount] = await Promise.all([
      fridgeService.countExpiring(auth.householdId),
      shoppingService.countUnpurchased(auth.householdId, auth.userId),
    ]);

    return jsonOk({ expiringCount, unpurchasedCount });
  } catch (err) {
    return handleApiError(err);
  }
}
