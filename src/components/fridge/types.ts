export interface FridgeItem {
  id: string;
  itemName: string;
  categoryName: string;
  storageTip: string;
  quantity: string;
  unitCode: string;
  unitLabel: string;
  storageLocation: string;
  expiryDate: string;
  daysLeft: number;
  expiryState: "expired" | "expiring" | "fresh";
}

export interface FridgeCategory {
  id: string;
  name: string;
}

export interface FridgeUnit {
  id: string;
  code: string;
  label: string;
}

export interface FridgeCatalogIngredient {
  id: string;
  name: string;
  categoryId: string;
  defaultUnitId: string;
}

export type FridgeDensity = "comfortable" | "compact";

export const fridgeLocationLabel: Record<string, string> = {
  cooler: "Ngăn mát",
  freezer: "Ngăn đông",
  pantry: "Kệ khô",
};

export function getCompatibleFridgeUnits(
  unitCode: string,
  units: FridgeUnit[]
): Array<{ code: string; label: string }> {
  if (unitCode === "g" || unitCode === "kg") {
    return [
      { code: "g", label: "g" },
      { code: "kg", label: "kg" },
    ];
  }
  if (unitCode === "ml" || unitCode === "l") {
    return [
      { code: "ml", label: "ml" },
      { code: "l", label: "lít" },
    ];
  }
  const found = units.find((u) => u.code === unitCode);
  return [{ code: unitCode, label: found?.label ?? unitCode }];
}
