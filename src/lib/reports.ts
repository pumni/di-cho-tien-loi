import { UnitConverter } from "@/lib/units";

export interface QuantityBreakdown {
  massKg: number;
  volumeL: number;
  countUnits: number;
}

export interface WasteRateByDimension {
  massPct: number | null;
  volumePct: number | null;
  countPct: number | null;
}

export interface ReportTxRow {
  txType: string;
  quantityDelta: string | number;
  unitCode: string;
  unitDimension: string;
}

const defaultConverter = new UnitConverter();

export function emptyQuantityBreakdown(): QuantityBreakdown {
  return { massKg: 0, volumeL: 0, countUnits: 0 };
}

export function addQuantityToBreakdown(
  target: QuantityBreakdown,
  quantity: number,
  unitCode: string,
  unitDimension: string,
  converter: UnitConverter = defaultConverter
): void {
  const absQty = Math.abs(quantity);
  if (!Number.isFinite(absQty) || absQty <= 0) return;

  if (unitDimension === "mass") {
    const kg =
      unitCode === "kg"
        ? absQty
        : converter.canConvert(unitCode, "kg")
          ? converter.convert(absQty, unitCode, "kg")
          : absQty;
    target.massKg = Number((target.massKg + kg).toFixed(3));
    return;
  }

  if (unitDimension === "volume") {
    const liters =
      unitCode === "l"
        ? absQty
        : converter.canConvert(unitCode, "l")
          ? converter.convert(absQty, unitCode, "l")
          : absQty;
    target.volumeL = Number((target.volumeL + liters).toFixed(3));
    return;
  }

  target.countUnits = Number((target.countUnits + absQty).toFixed(2));
}

export function aggregateReportQuantities(
  rows: ReportTxRow[],
  converter: UnitConverter = defaultConverter
): {
  purchase: QuantityBreakdown;
  consume: QuantityBreakdown;
  waste: QuantityBreakdown;
} {
  const result = {
    purchase: emptyQuantityBreakdown(),
    consume: emptyQuantityBreakdown(),
    waste: emptyQuantityBreakdown(),
  };

  for (const r of rows) {
    if (r.txType !== "purchase" && r.txType !== "consume" && r.txType !== "waste") continue;
    addQuantityToBreakdown(
      result[r.txType],
      Number(r.quantityDelta),
      r.unitCode,
      r.unitDimension,
      converter
    );
  }

  return result;
}

export function computeWasteRateByDimension(quantities: {
  purchase: QuantityBreakdown;
  waste: QuantityBreakdown;
}): WasteRateByDimension {
  const pct = (w: number, p: number) => (p > 0 ? Number(((w / p) * 100).toFixed(1)) : null);
  return {
    massPct: pct(quantities.waste.massKg, quantities.purchase.massKg),
    volumePct: pct(quantities.waste.volumeL, quantities.purchase.volumeL),
    countPct: pct(quantities.waste.countUnits, quantities.purchase.countUnits),
  };
}

export function formatWasteRateBreakdown(rates?: WasteRateByDimension): string {
  if (!rates) return "";
  const parts: string[] = [];
  if (rates.massPct !== null) parts.push(`KL ${rates.massPct}%`);
  if (rates.volumePct !== null) parts.push(`TT ${rates.volumePct}%`);
  if (rates.countPct !== null) parts.push(`Đếm ${rates.countPct}%`);
  return parts.join(" · ");
}

export function formatQuantityBreakdown(b: QuantityBreakdown | undefined): string {
  if (!b) return "Chưa có dữ liệu";
  const parts: string[] = [];
  if (b.massKg > 0) parts.push(`${Number(b.massKg.toFixed(2))} kg`);
  if (b.volumeL > 0) parts.push(`${Number(b.volumeL.toFixed(2))} lít`);
  if (b.countUnits > 0) parts.push(`${Number(b.countUnits.toFixed(1))} đv đếm`);
  return parts.length > 0 ? parts.join(" · ") : "0";
}
