import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { fridgeService } from "@/modules/fridge/service";

const wasteSchema = z.object({
  reason: z.string().max(255).optional(),
});

export async function POST(req: Request, context: RouteContext<"/api/fridge/[id]/waste">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã thực phẩm");
    const body = wasteSchema.parse(await req.json().catch(() => ({})));
    const updated = await fridgeService.markWasted(
      validId,
      auth.householdId,
      auth.userId,
      body.reason
    );
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
