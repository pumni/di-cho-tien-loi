import { and, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { foodCategories, inventoryTransactions, units } from "@/db/schema";
import { requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { aggregateReportQuantities } from "@/lib/reports";

export async function GET(req: Request) {
  try {
    const auth = await requireHousehold();
    const url = new URL(req.url);
    const range = url.searchParams.get("range") === "week" ? "week" : "month";
    const days = range === "week" ? 7 : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const rows = await db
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
      );

    const totals = { purchase: 0, consume: 0, waste: 0, adjust: 0 };
    const quantities = aggregateReportQuantities(rows);
    const byCategory = new Map<
      string,
      { category: string; purchase: number; consume: number; waste: number }
    >();
    const byDate = new Map<
      string,
      { date: string; purchase: number; consume: number; waste: number }
    >();

    for (const r of rows) {
      if (r.txType === "adjust") {
        totals.adjust += 1;
        continue;
      }

      const type = r.txType as "purchase" | "consume" | "waste";
      if (type !== "purchase" && type !== "consume" && type !== "waste") continue;

      totals[type] += 1;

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

    return jsonOk({
      range,
      totals,
      quantities,
      wasteRate:
        totals.purchase > 0 ? Number(((totals.waste / totals.purchase) * 100).toFixed(1)) : 0,
      byCategory: Array.from(byCategory.values()),
      timeline: Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
