import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { recipeService } from "@/modules/recipes/service";

const cookSchema = z.object({
  servings: z.coerce.number().int().min(1).max(20).optional(),
});

export async function GET(req: Request, context: RouteContext<"/api/recipes/[id]/cook">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã công thức");
    const url = new URL(req.url);
    const rawServings = Number(url.searchParams.get("servings"));
    const servings =
      Number.isInteger(rawServings) && rawServings >= 1 && rawServings <= 20
        ? rawServings
        : undefined;

    const preview = await recipeService.previewCook(
      validId,
      auth.householdId,
      auth.userId,
      auth.role,
      servings
    );
    return jsonOk(preview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request, context: RouteContext<"/api/recipes/[id]/cook">) {
  try {
    const auth = await requireHousehold();
    const { id } = await context.params;
    const validId = parseUuid(id, "Mã công thức");
    const body = cookSchema.parse(await req.json().catch(() => ({})));

    const result = await recipeService.cookNow(
      validId,
      auth.householdId,
      auth.userId,
      auth.role,
      body.servings
    );
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
