import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk, parseUuid } from "@/lib/errors";
import { recipeService } from "@/modules/recipes/service";

export async function GET(req: Request, context: RouteContext<"/api/recipes/[id]/check-fridge">) {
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

    const result = await recipeService.checkWithFridge(
      validId,
      auth.householdId,
      auth.userId,
      auth.role,
      servings
    );
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
