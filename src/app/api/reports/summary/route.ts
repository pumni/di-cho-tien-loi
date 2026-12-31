import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { reportsService } from "@/modules/reports/service";

export async function GET(req: Request) {
  try {
    const auth = await requireHousehold();
    const url = new URL(req.url);
    const range = url.searchParams.get("range") === "week" ? "week" : "month";
    const summary = await reportsService.getSummary(auth.householdId, range);
    return jsonOk(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
