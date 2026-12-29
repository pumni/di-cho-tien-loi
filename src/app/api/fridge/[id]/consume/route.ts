import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { fridgeService } from "@/modules/fridge/service";

const consumeSchema = z.object({
  quantity: z.coerce.number().positive(),
  unitCode: z.string().min(1).max(20).optional(),
  reason: z.string().max(255).optional(),
});

export async function POST(req: Request, context: RouteContext<"/api/fridge/[id]/consume">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã thực phẩm");
    const body = consumeSchema.parse(await req.json());
    const updated = await fridgeService.consume(
      validId,
      auth.householdId,
      auth.userId,
      body.quantity,
      body.unitCode,
      body.reason
    );
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
