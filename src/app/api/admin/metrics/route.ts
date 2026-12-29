import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, fridgeItems, recipes, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function GET() {
  try {
    await requireAdmin();

    const [[uCount], [fCount], [rCount], [aiGemini], [aiFallback], [aiCache]] =
      await Promise.all([
        db.select({ value: count() }).from(users),
        db.select({ value: count() }).from(fridgeItems),
        db.select({ value: count() }).from(recipes),
        db
          .select({ value: count() })
          .from(aiCallLogs)
          .where(eq(aiCallLogs.source, "gemini")),
        db
          .select({ value: count() })
          .from(aiCallLogs)
          .where(eq(aiCallLogs.source, "fallback_rule_based")),
        db
          .select({ value: count() })
          .from(aiCallLogs)
          .where(eq(aiCallLogs.source, "cache")),
      ]);

    return jsonOk({
      totalUsers: uCount?.value ?? 0,
      totalFridgeItems: fCount?.value ?? 0,
      totalRecipes: rCount?.value ?? 0,
      aiCalls: {
        gemini: aiGemini?.value ?? 0,
        fallback: aiFallback?.value ?? 0,
        cache: aiCache?.value ?? 0,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
