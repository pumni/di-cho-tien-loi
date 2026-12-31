import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { catalogService } from "@/modules/catalog/service";

export async function GET() {
  try {
    await requireAuth();
    const catalog = await catalogService.getCatalog();
    return jsonOk(catalog);
  } catch (err) {
    return handleApiError(err);
  }
}
