import { asc, avg, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  aiCallLogs,
  foodCategories,
  fridgeItems,
  ingredients,
  recipes,
  unitConversions,
  units,
  users,
} from "@/db/schema";

export const adminService = {
  async getMetrics() {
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

    return {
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
    };
  },

  async listUsers() {
    return db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
  },

  async listCategories() {
    return db.select().from(foodCategories).orderBy(asc(foodCategories.name));
  },

  async listUnits() {
    const [unitRows, conversions] = await Promise.all([
      db.select().from(units).orderBy(asc(units.dimension), asc(units.label)),
      db.select().from(unitConversions),
    ]);

    const unitById = new Map(unitRows.map((u) => [u.id, u]));

    return {
      units: unitRows,
      conversions: conversions.map((c) => ({
        fromUnitId: c.fromUnitId,
        toUnitId: c.toUnitId,
        fromCode: unitById.get(c.fromUnitId)?.code ?? "",
        toCode: unitById.get(c.toUnitId)?.code ?? "",
        factor: Number(c.factor),
      })),
    };
  },

  async listIngredients() {
    return db
      .select({
        id: ingredients.id,
        name: ingredients.name,
        normalizedName: ingredients.normalizedName,
        categoryId: ingredients.categoryId,
        categoryName: foodCategories.name,
        defaultUnitId: ingredients.defaultUnitId,
        defaultUnitLabel: units.label,
        aliases: ingredients.aliases,
        isVerified: ingredients.isVerified,
      })
      .from(ingredients)
      .innerJoin(foodCategories, eq(ingredients.categoryId, foodCategories.id))
      .innerJoin(units, eq(ingredients.defaultUnitId, units.id))
      .orderBy(asc(ingredients.name));
  },
};
