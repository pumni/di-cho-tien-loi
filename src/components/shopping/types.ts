export interface ShoppingCategory {
  id: string;
  name: string;
}

export interface ShoppingUnit {
  id: string;
  code: string;
  label: string;
}

export interface ShoppingListSummary {
  id: string;
  title: string;
  periodType: string;
  targetDate: string;
  isShared: boolean;
  createdBy?: string;
  totalItems: number;
  purchasedCount: number;
}

export interface ShoppingItem {
  id: string;
  itemName: string;
  categoryId: string;
  categoryName: string;
  categorySlug?: string;
  defaultShelfLifeDays: number;
  quantity: string;
  unitId: string;
  unitCode: string;
  unitLabel: string;
  isPurchased: boolean;
  movedToFridge: boolean;
  assignedTo: string | null;
  assignedToName: string | null;
  note: string | null;
}

export interface ShoppingCatalogIngredient {
  id: string;
  name: string;
  categoryId: string;
  defaultUnitId: string;
}

export interface FamilyMember {
  userId: string;
  fullName: string;
}

export interface CurrentShoppingUser {
  userId: string;
  role: string;
  householdRole: string | null;
}

export interface MoveDraft {
  itemId: string;
  itemName: string;
  quantity: string;
  unitLabel: string;
  expiryDate: string;
  storageLocation: "cooler" | "freezer" | "pantry";
}

export type ShoppingFilterMode = "all" | "remaining" | "purchased" | "mine" | "ready";
