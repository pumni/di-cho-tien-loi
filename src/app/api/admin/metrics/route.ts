import { avg, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { aiCallLogs, fridgeItems, recipes, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function GET() {
  try {
    await requireAdmin();

    const [
      [uCount],
      [fCount],
      [rCount],
      [aiProviders],
      [aiFallback],
      [aiCache],
      [aiTotal],
      [aiLatency],
      [aiErrors],
      recentErrors,
    ] = await Promise.all([
      db.select({ value: count() }).from(users),
      db.select({ value: count() }).from(fridgeItems),
      db.select({ value: count() }).from(recipes),
      // Keep legacy Gemini-only rows visible after source was normalized to `ai`.
      db
        .select({ value: count() })
        .from(aiCallLogs)
        .where(inArray(aiCallLogs.source, ["ai", "gemini"])),
      db
        .select({ value: count() })
        .from(aiCallLogs)
        .where(eq(aiCallLogs.source, "fallback_rule_based")),
      db.select({ value: count() }).from(aiCallLogs).where(eq(aiCallLogs.source, "cache")),
      db.select({ value: count() }).from(aiCallLogs),
      db.select({ avgMs: avg(aiCallLogs.latencyMs) }).from(aiCallLogs),
      db.select({ value: count() }).from(aiCallLogs).where(eq(aiCallLogs.isSuccess, false)),
      db
        .select({
          id: aiCallLogs.id,
          source: aiCallLogs.source,
          providerLabel: aiCallLogs.providerLabel,
          providerModel: aiCallLogs.providerModel,
          latencyMs: aiCallLogs.latencyMs,
          errorCode: aiCallLogs.errorCode,
          createdAt: aiCallLogs.createdAt,
        })
        .from(aiCallLogs)
        .where(eq(aiCallLogs.isSuccess, false))
        .orderBy(desc(aiCallLogs.createdAt))
        .limit(5),
    ]);

    const totalAi = aiTotal?.value ?? 0;
    const errorCount = aiErrors?.value ?? 0;
    const avgLatencyMs = aiLatency?.avgMs ? Math.round(Number(aiLatency.avgMs)) : 0;
    const successRate =
      totalAi > 0 ? Number((((totalAi - errorCount) / totalAi) * 100).toFixed(1)) : 100;

    return jsonOk({
      totalUsers: uCount?.value ?? 0,
      totalFridgeItems: fCount?.value ?? 0,
      totalRecipes: rCount?.value ?? 0,
      aiCalls: {
        ai: aiProviders?.value ?? 0,
        fallback: aiFallback?.value ?? 0,
        cache: aiCache?.value ?? 0,
      },
      aiPerformance: {
        totalCalls: totalAi,
        avgLatencyMs,
        errorCount,
        successRate,
        recentErrors,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
