import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { familyService } from "@/modules/family/service";

export async function GET() {
  try {
    const auth = await requireHousehold();
    const overview = await familyService.getOverview(auth.householdId);
    return jsonOk(overview);
  } catch (err) {
    return handleApiError(err);
  }
}
