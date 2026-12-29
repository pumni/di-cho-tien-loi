import {
  type CatalogAliasIndex,
  canonicalIngredientKey,
  ingredientsMatch,
} from "@/lib/ingredient-matcher";
import { BUILTIN_UNITS, type UnitConverter, type UnitDimension, unitConverter } from "@/lib/units";
import { daysUntil } from "@/lib/utils";

export interface PoolRecipeIngredient {
  recipeId: string;
  ingredientId?: string | null;
  displayName: string;
  quantity: string | number;
  unitId: string;
  unitCode: string;
  unitLabel: string;
  unitDimension?: UnitDimension | string;
  isOptional?: boolean;
}

export interface PoolFridgeItem {
  id: string;
  ingredientId?: string | null;
  itemName: string;
  quantity: string | number;
  unitId?: string;
  unitCode: string;
  unitLabel: string;
  expiryDate: string;
}

export interface PoolPlanEntry {
  recipeId: string;
  servings: number;
  recipeServings: number;
}

export interface MissingIngredientSummary {
  ingredientId: string | null;
  name: string;
  requiredQty: number;
  inFridgeQty: number;
  missingQty: number;
  unitId: string;
  unitCode: string;
  unitLabel: string;
}

export interface CookDeductionItem {
  fridgeItemId: string;
  itemName: string;
  expiryDate: string;
  deductQty: number;
  currentQty: number;
  unitCode: string;
  unitLabel: string;
}

export interface ExpiredMatchWarning {
  fridgeItemId: string;
  itemName: string;
  expiryDate: string;
  daysExpired: number;
  quantity: number;
  unitLabel: string;
}

function getDimension(unitCode: string, explicit?: string): UnitDimension {
  if (explicit === "mass" || explicit === "volume" || explicit === "count") {
    return explicit;
  }
  return BUILTIN_UNITS[unitCode]?.dimension ?? "count";
}

function isUsableExpiry(expiryDate: string, now: Date): boolean {
  return daysUntil(expiryDate, now) >= 0;
}

/**
 * Pure, unit-testable missing ingredient calculation across uncooked meal plan entries:
 * - Excludes optional recipe ingredients (`isOptional === true`)
 * - Excludes expired fridge batches (`daysLeft < 0`)
 * - Groups requirements by canonical ingredient (ID / alias / normalized name) + dimension
 *   so `500 g` + `0.5 kg` of the same ingredient share ONE inventory pool (no double counting!)
 * - Matches using `ingredientsMatch` with catalog aliases (no raw substring false positives)
 */
export function computeMissingIngredientsFromPool(params: {
  entries: PoolPlanEntry[];
  recipeIngredients: PoolRecipeIngredient[];
  fridgeItems: PoolFridgeItem[];
  catalogIndex?: CatalogAliasIndex;
  converter?: UnitConverter;
  now?: Date;
}): MissingIngredientSummary[] {
  const {
    entries,
    recipeIngredients: reqRows,
    fridgeItems: rawFridge,
    catalogIndex,
    converter = unitConverter,
    now = new Date(),
  } = params;

  if (entries.length === 0) return [];

  // Only count usable (non-expired) fridge stock
  const usableFridge = rawFridge.filter((f) => isUsableExpiry(f.expiryDate, now));

  const needed = new Map<
    string,
    {
      ingredientId: string | null;
      name: string;
      qty: number;
      dimension: UnitDimension;
      unitId: string;
      unitCode: string;
      unitLabel: string;
      unitRefs: Map<string, { unitId: string; unitCode: string; unitLabel: string }>;
    }
  >();

  for (const entry of entries) {
    const scale = entry.recipeServings > 0 ? entry.servings / entry.recipeServings : 1;
    const rIngs = reqRows.filter((r) => r.recipeId === entry.recipeId && !r.isOptional);

    for (const r of rIngs) {
      const addQty = Number(r.quantity) * scale;
      if (!Number.isFinite(addQty) || addQty <= 0) continue;

      const dimension = getDimension(r.unitCode, r.unitDimension);
      const baseKey = canonicalIngredientKey(
        { ingredientId: r.ingredientId, name: r.displayName },
        catalogIndex
      );
      // Separate incompatible count units (e.g. "qua" vs "bo"), merge convertible mass/volume units
      const groupKey =
        dimension === "count" ? `${baseKey}:count:${r.unitCode}` : `${baseKey}:${dimension}`;

      const prev = needed.get(groupKey);
      if (prev) {
        if (prev.unitCode === r.unitCode) {
          prev.qty += addQty;
        } else if (converter.canConvert(r.unitCode, prev.unitCode)) {
          prev.qty += converter.convert(addQty, r.unitCode, prev.unitCode);
        } else {
          // Incompatible unit despite same dimension (e.g. custom non-builtin unit)
          const fallbackKey = `${groupKey}:${r.unitCode}`;
          const existingFallback = needed.get(fallbackKey);
          if (existingFallback) {
            existingFallback.qty += addQty;
          } else {
            needed.set(fallbackKey, {
              ingredientId: r.ingredientId ?? null,
              name: r.displayName,
              qty: addQty,
              dimension,
              unitId: r.unitId,
              unitCode: r.unitCode,
              unitLabel: r.unitLabel,
              unitRefs: new Map([
                [r.unitCode, { unitId: r.unitId, unitCode: r.unitCode, unitLabel: r.unitLabel }],
              ]),
            });
          }
          continue;
        }
        prev.unitRefs.set(r.unitCode, {
          unitId: r.unitId,
          unitCode: r.unitCode,
          unitLabel: r.unitLabel,
        });
        if (!prev.ingredientId && r.ingredientId) {
          prev.ingredientId = r.ingredientId;
        }
      } else {
        needed.set(groupKey, {
          ingredientId: r.ingredientId ?? null,
          name: r.displayName,
          qty: addQty,
          dimension,
          unitId: r.unitId,
          unitCode: r.unitCode,
          unitLabel: r.unitLabel,
          unitRefs: new Map([
            [r.unitCode, { unitId: r.unitId, unitCode: r.unitCode, unitLabel: r.unitLabel }],
          ]),
        });
      }
    }
  }

  // Track remaining stock per fridge batch so overlapping requirements cannot double-count stock
  const remainingById = new Map<string, number>();
  for (const f of usableFridge) {
    remainingById.set(f.id, Math.max(0, Number(f.quantity)));
  }

  const missing: MissingIngredientSummary[] = [];

  for (const req of needed.values()) {
    // Normalize display unit to base unit ("g" / "ml") if mixed units were merged and base exists
    let targetUnitId = req.unitId;
    let targetUnitCode = req.unitCode;
    let targetUnitLabel = req.unitLabel;
    let targetQty = req.qty;

    if (req.unitRefs.size > 1) {
      const preferredBase = req.dimension === "mass" ? "g" : req.dimension === "volume" ? "ml" : "";
      const baseRef = preferredBase ? req.unitRefs.get(preferredBase) : undefined;
      if (baseRef && baseRef.unitCode !== targetUnitCode) {
        if (converter.canConvert(targetUnitCode, baseRef.unitCode)) {
          targetQty = converter.convert(targetQty, targetUnitCode, baseRef.unitCode);
          targetUnitId = baseRef.unitId;
          targetUnitCode = baseRef.unitCode;
          targetUnitLabel = baseRef.unitLabel;
        }
      }
    }

    const matches = usableFridge.filter((f) =>
      ingredientsMatch(
        { ingredientId: req.ingredientId, name: req.name },
        { ingredientId: f.ingredientId, name: f.itemName },
        catalogIndex
      )
    );

    let available = 0;
    for (const m of matches) {
      const rem = remainingById.get(m.id) ?? 0;
      if (rem <= 0.0001) continue;

      if (m.unitCode === targetUnitCode) {
        const take = Math.min(rem, Math.max(0, targetQty - available));
        available += take;
        remainingById.set(m.id, Math.max(0, Number((rem - take).toFixed(4))));
      } else if (converter.canConvert(m.unitCode, targetUnitCode)) {
        const remInTarget = converter.convert(rem, m.unitCode, targetUnitCode);
        const takeInTarget = Math.min(remInTarget, Math.max(0, targetQty - available));
        const takeInBatch = converter.convert(takeInTarget, targetUnitCode, m.unitCode);
        available += takeInTarget;
        remainingById.set(m.id, Math.max(0, Number((rem - takeInBatch).toFixed(4))));
      }
    }

    if (available < targetQty - 0.0001) {
      missing.push({
        ingredientId: req.ingredientId,
        name: req.name,
        requiredQty: Number(targetQty.toFixed(2)),
        inFridgeQty: Number(available.toFixed(2)),
        missingQty: Number((targetQty - available).toFixed(2)),
        unitId: targetUnitId,
        unitCode: targetUnitCode,
        unitLabel: targetUnitLabel,
      });
    }
  }

  return missing;
}

/**
 * Pure, unit-testable FIFO deduction planner for cooking a meal:
 * - Excludes optional recipe ingredients (`isOptional === true`)
 * - Strictly excludes expired fridge batches (`daysLeft < 0`) from auto-deduction
 * - Returns `expiredWarnings` for any matching expired batch so users can review/waste safely
 * - Uses `ingredientsMatch` with catalog aliases
 */
export function planFifoDeductionsFromPool(params: {
  recipeIngredients: Array<{
    ingredientId?: string | null;
    displayName: string;
    quantity: string | number;
    unitCode: string;
    isOptional?: boolean;
  }>;
  fridgeItems: PoolFridgeItem[];
  scale: number;
  catalogIndex?: CatalogAliasIndex;
  converter?: UnitConverter;
  now?: Date;
}): {
  deductions: CookDeductionItem[];
  expiredWarnings: ExpiredMatchWarning[];
} {
  const {
    recipeIngredients: rIngs,
    fridgeItems: rawFridge,
    scale,
    catalogIndex,
    converter = unitConverter,
    now = new Date(),
  } = params;

  const sortedFridge = [...rawFridge].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const usableFridge = sortedFridge.filter((f) => isUsableExpiry(f.expiryDate, now));
  const expiredFridge = sortedFridge.filter((f) => !isUsableExpiry(f.expiryDate, now));

  const remainingById = new Map<string, number>();
  for (const f of usableFridge) {
    remainingById.set(f.id, Math.max(0, Number(f.quantity)));
  }

  const planned = new Map<string, CookDeductionItem>();
  const expiredWarningsMap = new Map<string, ExpiredMatchWarning>();

  for (const req of rIngs) {
    if (req.isOptional) continue;

    let remainingNeeded = Number(req.quantity) * scale;
    if (!Number.isFinite(remainingNeeded) || remainingNeeded <= 0) continue;

    const reqMatchable = { ingredientId: req.ingredientId, name: req.displayName };

    // Collect expired matches for user warning (never auto-deduct them)
    for (const expBatch of expiredFridge) {
      if (expiredWarningsMap.has(expBatch.id)) continue;
      if (
        ingredientsMatch(
          reqMatchable,
          { ingredientId: expBatch.ingredientId, name: expBatch.itemName },
          catalogIndex
        )
      ) {
        const dLeft = daysUntil(expBatch.expiryDate, now);
        expiredWarningsMap.set(expBatch.id, {
          fridgeItemId: expBatch.id,
          itemName: expBatch.itemName,
          expiryDate: expBatch.expiryDate,
          daysExpired: Math.abs(dLeft),
          quantity: Number(expBatch.quantity),
          unitLabel: expBatch.unitLabel,
        });
      }
    }

    const matchingBatches = usableFridge.filter((f) =>
      ingredientsMatch(
        reqMatchable,
        { ingredientId: f.ingredientId, name: f.itemName },
        catalogIndex
      )
    );

    for (const batch of matchingBatches) {
      if (remainingNeeded <= 0.0001) break;
      const availableInBatch = remainingById.get(batch.id) ?? 0;
      if (availableInBatch <= 0.0001) continue;

      let needInBatchUnit = remainingNeeded;
      if (batch.unitCode !== req.unitCode) {
        if (converter.canConvert(req.unitCode, batch.unitCode)) {
          needInBatchUnit = converter.convert(remainingNeeded, req.unitCode, batch.unitCode);
        } else {
          continue;
        }
      }

      const deductInBatchUnit = Math.min(availableInBatch, needInBatchUnit);
      if (deductInBatchUnit <= 0.0001) continue;

      const roundedDeduct = Number(deductInBatchUnit.toFixed(3));
      remainingById.set(
        batch.id,
        Math.max(0, Number((availableInBatch - roundedDeduct).toFixed(3)))
      );

      if (batch.unitCode === req.unitCode) {
        remainingNeeded -= roundedDeduct;
      } else {
        remainingNeeded -= converter.convert(roundedDeduct, batch.unitCode, req.unitCode);
      }

      const prev = planned.get(batch.id);
      if (prev) {
        prev.deductQty = Number((prev.deductQty + roundedDeduct).toFixed(3));
      } else {
        planned.set(batch.id, {
          fridgeItemId: batch.id,
          itemName: batch.itemName,
          expiryDate: batch.expiryDate,
          deductQty: roundedDeduct,
          currentQty: Number(batch.quantity),
          unitCode: batch.unitCode,
          unitLabel: batch.unitLabel,
        });
      }
    }
  }

  return {
    deductions: Array.from(planned.values()),
    expiredWarnings: Array.from(expiredWarningsMap.values()),
  };
}
