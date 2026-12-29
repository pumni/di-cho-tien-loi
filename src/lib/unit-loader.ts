import { db } from "@/db";
import { unitConversions, units } from "@/db/schema";
import { UnitConverter, type UnitDimension } from "@/lib/units";

const CACHE_TTL_MS = 60_000;

const globalCache = globalThis as unknown as {
  __unitConverterCache?: { converter: UnitConverter; expiresAt: number };
};

export type UnitDbExecutor = Pick<typeof db, "select">;

export function invalidateUnitConverterCache(): void {
  globalCache.__unitConverterCache = undefined;
}

/**
 * Load a UnitConverter populated with live PostgreSQL `units` and `unit_conversions`.
 * Uses a short in-memory cache invalidated whenever Admin modifies units or conversion rules.
 */
export async function loadUnitConverter(executor?: UnitDbExecutor): Promise<UnitConverter> {
  const now = Date.now();
  if (
    !executor &&
    globalCache.__unitConverterCache &&
    globalCache.__unitConverterCache.expiresAt > now
  ) {
    return globalCache.__unitConverterCache.converter;
  }

  const client = executor ?? db;
  const unitRows = await client
    .select({ id: units.id, code: units.code, dimension: units.dimension })
    .from(units);
  const convRows = await client
    .select({
      fromUnitId: unitConversions.fromUnitId,
      toUnitId: unitConversions.toUnitId,
      factor: unitConversions.factor,
    })
    .from(unitConversions);

  const codeById = new Map(unitRows.map((u) => [u.id, u.code]));
  const rules = convRows
    .map((r) => ({
      fromCode: codeById.get(r.fromUnitId) ?? "",
      toCode: codeById.get(r.toUnitId) ?? "",
      factor: Number(r.factor),
    }))
    .filter((r) => r.fromCode && r.toCode && Number.isFinite(r.factor) && r.factor > 0);

  const dimensions = unitRows.map((u) => ({
    code: u.code,
    dimension: u.dimension as UnitDimension,
  }));

  const converter = new UnitConverter(rules, dimensions);

  if (!executor) {
    globalCache.__unitConverterCache = {
      converter,
      expiresAt: now + CACHE_TTL_MS,
    };
  }

  return converter;
}
