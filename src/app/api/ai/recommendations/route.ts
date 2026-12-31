import { z } from "zod";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";
import { loadCatalogIngredients } from "@/lib/ingredient-lookup";
import { checkRateLimit } from "@/lib/rate-limit";
import { loadUnitConverter } from "@/lib/unit-loader";
import { normalizeAllergies } from "@/services/ai/allergies";
import { getAiContextPreview, loadRecommendationInputs } from "@/services/ai/context";
import { MealRecommendationFacade } from "@/services/ai/facade";
import { RecommendationPostProcessor } from "@/services/ai/post-processor";

const aiRequestSchema = z.object({
  servings: z.coerce.number().int().min(1).max(20).optional(),
  maxPrepMinutes: z.coerce.number().int().min(10).max(180).optional().default(45),
  maxSuggestions: z.coerce.number().int().min(1).max(6).optional().default(4),
  cuisinePreference: z.string().min(1).max(80).optional(),
  dietType: z.string().min(1).max(50).optional(),
  prioritizeExpiring: z.boolean().optional().default(true),
  includeHouseholdAllergies: z.boolean().optional().default(true),
  extraAllergies: z.array(z.string().min(1).max(60)).optional().default([]),
  forceRefresh: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    const auth = await requireHousehold();
    const preview = await getAiContextPreview(auth.householdId, auth.userId);
    return jsonOk(preview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    const limit = checkRateLimit(`ai:${auth.householdId}:${auth.userId}`, 20, 60_000);
    if (!limit.allowed) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Bạn đã gửi quá nhiều yêu cầu gợi ý AI. Vui lòng thử lại sau ${limit.retryAfterSeconds} giây.`
      );
    }
    const householdLimit = checkRateLimit(`ai:household:${auth.householdId}`, 20, 60_000);
    if (!householdLimit.allowed) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Gia đình đã gửi quá nhiều yêu cầu gợi ý AI. Vui lòng thử lại sau ${householdLimit.retryAfterSeconds} giây.`
      );
    }
    const body = aiRequestSchema.parse(await req.json().catch(() => ({})));

    const [inputs, { aliasIndex }, converter] = await Promise.all([
      loadRecommendationInputs(auth.householdId, auth.userId, body.includeHouseholdAllergies),
      loadCatalogIngredients(),
      loadUnitConverter(),
    ]);

    const allergies = normalizeAllergies([
      ...inputs.personalAllergies,
      ...inputs.householdAllergies,
      ...body.extraAllergies,
    ]);

    const facade = new MealRecommendationFacade(
      inputs.strategy,
      undefined,
      new RecommendationPostProcessor(converter)
    );
    const result = await facade.getRecommendations(
      {
        householdId: auth.householdId,
        fridgeItems: inputs.usableFridge,
        servings: body.servings ?? inputs.pref?.defaultServings ?? 2,
        maxPrepMinutes: body.maxPrepMinutes,
        maxSuggestions: body.maxSuggestions,
        cuisinePreference:
          body.cuisinePreference ?? inputs.pref?.favoriteCuisines?.[0] ?? "Việt Nam",
        dietType: body.dietType ?? inputs.pref?.dietType ?? "balanced",
        prioritizeExpiring: body.prioritizeExpiring,
        allergies,
        recentMealTitles: inputs.recentMealTitles,
        favoriteRecipeTitles: inputs.favoriteRecipeTitles,
        availableUnitCodes: inputs.availableUnitCodes,
      },
      auth.userId,
      body.forceRefresh,
      aliasIndex
    );

    return jsonOk({ ...result, appliedAllergies: allergies });
  } catch (err) {
    return handleApiError(err);
  }
}
