import { cache } from "react";
import { fridgeService } from "@/modules/fridge/service";
import { shoppingService } from "@/modules/shopping/service";

/**
 * Per-request deduplicated loaders for Server Components (e.g. AppLayout + DashboardPage)
 * so shared reads run only once within a single render pass.
 */
export const getCachedActiveFridge = cache(async (householdId: string) =>
  fridgeService.listActive(householdId)
);

export const getCachedShoppingLists = cache(async (householdId: string, userId?: string) =>
  shoppingService.listByHousehold(householdId, userId)
);
