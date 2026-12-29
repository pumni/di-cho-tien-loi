import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { householdMembers, userPreferences } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";
import { loadCatalogIngredients } from "@/lib/ingredient-lookup";
import { checkRateLimit } from "@/lib/rate-limit";
import { loadUnitConverter } from "@/lib/unit-loader";
import { normalizeText } from "@/lib/utils";
import { resolveHouseholdStrategy } from "@/modules/ai-config/service";
import { fridgeService } from "@/modules/fridge/service";
import { MealRecommendationFacade } from "@/services/ai/facade";
import { RecommendationPostProcessor } from "@/services/ai/post-processor";

const aiRequestSchema = z.object({
  servings: z.coerce.number().int().min(1).max(20).optional(),
  maxPrepMinutes: z.coerce.number().int().min(10).max(180).optional().default(45),
  cuisinePreference: z.string().min(1).max(80).optional(),
  dietType: z.string().min(1).max(50).optional(),
  prioritizeExpiring: z.boolean().optional().default(true),
  includeHouseholdAllergies: z.boolean().optional().default(true),
  extraAllergies: z.array(z.string().min(1).max(60)).optional().default([]),
  forceRefresh: z.boolean().optional().default(false),
});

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

    const [[pref], householdAllergyRows, activeFridge, { aliasIndex }, converter, strategy] =
      await Promise.all([
        db.select().from(userPreferences).where(eq(userPreferences.userId, auth.userId)).limit(1),
        body.includeHouseholdAllergies
          ? db
              .select({ allergies: userPreferences.allergies })
              .from(householdMembers)
              .innerJoin(userPreferences, eq(householdMembers.userId, userPreferences.userId))
              .where(eq(householdMembers.householdId, auth.householdId))
          : Promise.resolve([]),
        fridgeService.listActive(auth.householdId, {
          expiryState: "all",
        }),
        loadCatalogIngredients(),
        loadUnitConverter(),
        resolveHouseholdStrategy(auth.householdId),
      ]);

    const usableFridge = activeFridge
      .filter((f) => f.daysLeft >= 0)
      .map((f) => ({
        id: f.id,
        ingredientId: f.ingredientId,
        itemName: f.itemName,
        normalizedName: normalizeText(f.itemName),
        quantity: Number(f.quantity),
        unitCode: f.unitCode,
        expiryDate: f.expiryDate,
        daysLeft: f.daysLeft,
        isExpiringSoon: f.daysLeft <= 3,
      }));

    // Merge allergies only (no PII such as email or fullName leaves the database)
    const householdAllergies = householdAllergyRows.flatMap((row) => row.allergies ?? []);
    const allergies = Array.from(
      new Set([...(pref?.allergies ?? []), ...householdAllergies, ...body.extraAllergies])
    );

    const facade = new MealRecommendationFacade(
      strategy,
      undefined,
      new RecommendationPostProcessor(converter)
    );
    const result = await facade.getRecommendations(
      {
        householdId: auth.householdId,
        fridgeItems: usableFridge,
        servings: body.servings ?? pref?.defaultServings ?? 2,
        maxPrepMinutes: body.maxPrepMinutes,
        cuisinePreference: body.cuisinePreference ?? pref?.favoriteCuisines?.[0] ?? "Việt Nam",
        dietType: body.dietType ?? pref?.dietType ?? "balanced",
        prioritizeExpiring: body.prioritizeExpiring,
        allergies,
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
