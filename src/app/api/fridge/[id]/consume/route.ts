import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { fridgeService } from "@/modules/fridge/service";

const consumeSchema = z.object({
  quantity: z.coerce.number().positive(),
  unitCode: z.string().min(1).max(20).optional(),
  reason: z.string().max(255).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const body = consumeSchema.parse(await req.json());
    const updated = await fridgeService.consume(
      id,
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
