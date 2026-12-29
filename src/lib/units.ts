export type UnitDimension = "mass" | "volume" | "count";

export interface UnitDefinition {
  code: string;
  label: string;
  dimension: UnitDimension;
  /** Factor to convert 1 unit into base unit (g for mass, ml for volume, 1 for count) */
  toBaseFactor: number;
}

export const BUILTIN_UNITS: Record<string, UnitDefinition> = {
  g: { code: "g", label: "g", dimension: "mass", toBaseFactor: 1 },
  kg: { code: "kg", label: "kg", dimension: "mass", toBaseFactor: 1000 },
  ml: { code: "ml", label: "ml", dimension: "volume", toBaseFactor: 1 },
  l: { code: "l", label: "lít", dimension: "volume", toBaseFactor: 1000 },
  qua: { code: "qua", label: "quả", dimension: "count", toBaseFactor: 1 },
  bo: { code: "bo", label: "bó", dimension: "count", toBaseFactor: 1 },
  goi: { code: "goi", label: "gói", dimension: "count", toBaseFactor: 1 },
  hop: { code: "hop", label: "hộp", dimension: "count", toBaseFactor: 1 },
  muong: { code: "muong", label: "muỗng", dimension: "count", toBaseFactor: 1 },
  cu: { code: "cu", label: "củ", dimension: "count", toBaseFactor: 1 },
};

export class UnitConverter {
  canConvert(fromCode: string, toCode: string): boolean {
    if (fromCode === toCode) return true;
    const from = BUILTIN_UNITS[fromCode];
    const to = BUILTIN_UNITS[toCode];
    if (!from || !to) return false;
    return from.dimension === to.dimension && from.dimension !== "count";
  }

  convert(qty: number, fromCode: string, toCode: string): number {
    if (fromCode === toCode) return qty;
    const from = BUILTIN_UNITS[fromCode];
    const to = BUILTIN_UNITS[toCode];
    if (!from || !to || from.dimension !== to.dimension || from.dimension === "count") {
      throw new Error(`Không thể quy đổi từ đơn vị "${fromCode}" sang "${toCode}".`);
    }
    const baseQty = qty * from.toBaseFactor;
    return Number((baseQty / to.toBaseFactor).toFixed(4));
  }
}

export const unitConverter = new UnitConverter();
