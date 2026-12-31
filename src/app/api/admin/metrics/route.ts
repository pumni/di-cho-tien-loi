import { requireAdmin } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { adminService } from "@/modules/admin/service";

export async function GET() {
  try {
    await requireAdmin();
    const metrics = await adminService.getMetrics();
    return jsonOk(metrics);
  } catch (err) {
    return handleApiError(err);
  }
}
