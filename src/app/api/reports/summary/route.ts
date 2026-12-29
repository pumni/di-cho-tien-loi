import { and, desc, eq, gt, gte } from "drizzle-orm";
import { db } from "@/db";
import { foodCategories, inventoryTransactions, recipes, units } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import {
  addQuantityToBreakdown,
  aggregateReportQuantities,
  computeWasteRateByDimension,
  emptyQuantityBreakdown,
  type QuantityBreakdown,
} from "@/lib/reports";
import { loadUnitConverter } from "@/lib/unit-loader";
import { normalizeText } from "@/lib/utils";

export async function GET(req: Request) {
  try {
    const auth = await requireHousehold();
    const url = new URL(req.url);
    const range = url.searchParams.get("range") === "week" ? "week" : "month";
    const days = range === "week" ? 7 : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [rows, converter, topRecipes] = await Promise.all([
      db
        .select({
          txType: inventoryTransactions.txType,
          quantityDelta: inventoryTransactions.quantityDelta,
          occurredAt: inventoryTransactions.occurredAt,
          categoryName: foodCategories.name,
          itemName: inventoryTransactions.itemName,
          unitCode: units.code,
          unitDimension: units.dimension,
        })
        .from(inventoryTransactions)
        .leftJoin(foodCategories, eq(inventoryTransactions.categoryId, foodCategories.id))
        .innerJoin(units, eq(inventoryTransactions.unitId, units.id))
        .where(
          and(
            eq(inventoryTransactions.householdId, auth.householdId),
            gte(inventoryTransactions.occurredAt, since)
          )
        ),
      loadUnitConverter(),
      db
        .select({
          id: recipes.id,
          title: recipes.title,
          cookCount: recipes.cookCount,
          prepMinutes: recipes.prepMinutes,
        })
        .from(recipes)
        .where(and(eq(recipes.isApproved, true), gt(recipes.cookCount, 0)))
        .orderBy(desc(recipes.cookCount))
        .limit(5),
    ]);

    const totals = { purchase: 0, consume: 0, waste: 0, adjust: 0 };
    const quantities = aggregateReportQuantities(rows, converter);
    const wasteRateByDimension = computeWasteRateByDimension(quantities);
    const byCategory = new Map<
      string,
      { category: string; purchase: number; consume: number; waste: number }
    >();
    const byDate = new Map<
      string,
      { date: string; purchase: number; consume: number; waste: number }
    >();
    const wastedByItem = new Map<
      string,
      { itemName: string; count: number; breakdown: QuantityBreakdown }
    >();

    for (const r of rows) {
      if (r.txType === "adjust") {
        totals.adjust += 1;
        continue;
      }

      const type = r.txType as "purchase" | "consume" | "waste";
      if (type !== "purchase" && type !== "consume" && type !== "waste") continue;

      totals[type] += 1;

      if (type === "waste") {
        const key = normalizeText(r.itemName) || r.itemName.toLowerCase();
        const existing = wastedByItem.get(key) ?? {
          itemName: r.itemName,
          count: 0,
          breakdown: emptyQuantityBreakdown(),
        };
        existing.count += 1;
        addQuantityToBreakdown(
          existing.breakdown,
          Number(r.quantityDelta),
          r.unitCode,
          r.unitDimension,
          converter
        );
        wastedByItem.set(key, existing);
      }

      const catKey = r.categoryName ?? "Khác";
      const catEntry = byCategory.get(catKey) ?? {
        category: catKey,
        purchase: 0,
        consume: 0,
        waste: 0,
      };
      catEntry[type] += 1;
      byCategory.set(catKey, catEntry);

      const dateKey = r.occurredAt.toISOString().slice(0, 10);
      const dateEntry = byDate.get(dateKey) ?? {
        date: dateKey,
        purchase: 0,
        consume: 0,
        waste: 0,
      };
      dateEntry[type] += 1;
      byDate.set(dateKey, dateEntry);
    }

    const topWastedItems = Array.from(wastedByItem.values())
      .sort((a, b) => b.count - a.count || b.breakdown.massKg - a.breakdown.massKg)
      .slice(0, 5);

    return jsonOk({
      range,
      totals,
      quantities,
      wasteRate:
        totals.purchase > 0 ? Number(((totals.waste / totals.purchase) * 100).toFixed(1)) : 0,
      wasteRateByDimension,
      topWastedItems,
      topRecipes,
      byCategory: Array.from(byCategory.values()),
      timeline: Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
