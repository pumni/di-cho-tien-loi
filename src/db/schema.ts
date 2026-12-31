import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

// ------------------------------------------------------------
// 1. Users, Preferences & Households
// ------------------------------------------------------------
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  role: varchar("role", { length: 20 }).notNull().default("owner"), // owner | member | admin
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  favoriteCuisines: text("favorite_cuisines")
    .array()
    .notNull()
    .default(sql`ARRAY['Việt Nam']::text[]`),
  allergies: text("allergies").array().notNull().default(sql`ARRAY[]::text[]`),
  dietType: varchar("diet_type", { length: 50 }).notNull().default("balanced"),
  defaultServings: integer("default_servings").notNull().default(2),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const households = pgTable("households", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const householdMembers = pgTable(
  "household_members",
  {
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 20 }).notNull().default("member"), // owner | member
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.householdId, t.userId] }),
    index("idx_household_members_user").on(t.userId, t.joinedAt),
  ]
);

export const householdInvites = pgTable(
  "household_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 16 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_household_invites_household").on(t.householdId)]
);

// ------------------------------------------------------------
// 2. Catalog: Categories, Units, Unit Conversions & Ingredients
// ------------------------------------------------------------
export const foodCategories = pgTable("food_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 80 }).notNull().unique(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  storageTip: text("storage_tip").notNull(),
  defaultShelfLifeDays: integer("default_shelf_life_days").notNull().default(7),
});

export const units = pgTable("units", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  label: varchar("label", { length: 40 }).notNull(),
  dimension: varchar("dimension", { length: 20 }).notNull(), // mass | volume | count
});

export const unitConversions = pgTable(
  "unit_conversions",
  {
    fromUnitId: uuid("from_unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    toUnitId: uuid("to_unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    factor: numeric("factor", { precision: 14, scale: 6 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.fromUnitId, t.toUnitId] })]
);

export const ingredients = pgTable("ingredients", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  normalizedName: varchar("normalized_name", { length: 120 }).notNull().unique(),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => foodCategories.id, { onDelete: "restrict" }),
  defaultUnitId: uuid("default_unit_id")
    .notNull()
    .references(() => units.id, { onDelete: "restrict" }),
  aliases: text("aliases").array().notNull().default(sql`ARRAY[]::text[]`),
  isVerified: boolean("is_verified").notNull().default(true),
});

// ------------------------------------------------------------
// 3. Shopping Lists
// ------------------------------------------------------------
export const shoppingLists = pgTable(
  "shopping_lists",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 140 }).notNull(),
    periodType: varchar("period_type", { length: 20 }).notNull().default("daily"), // daily | weekly
    targetDate: date("target_date").notNull(),
    isShared: boolean("is_shared").notNull().default(true),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_shopping_lists_household_target").on(t.householdId, t.targetDate, t.createdAt)]
);

export const shoppingListItems = pgTable(
  "shopping_list_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listId: uuid("list_id")
      .notNull()
      .references(() => shoppingLists.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id").references(() => ingredients.id, {
      onDelete: "set null",
    }),
    itemName: varchar("item_name", { length: 140 }).notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => foodCategories.id, { onDelete: "restrict" }),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    isPurchased: boolean("is_purchased").notNull().default(false),
    movedToFridge: boolean("moved_to_fridge").notNull().default(false),
    assignedTo: uuid("assigned_to").references(() => users.id, {
      onDelete: "set null",
    }),
    note: varchar("note", { length: 255 }),
    purchasedAt: timestamp("purchased_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_shopping_items_list").on(t.listId, t.isPurchased),
    check("chk_shopping_qty_positive", sql`${t.quantity} > 0`),
  ]
);

// ------------------------------------------------------------
// 4. Fridge Inventory & Immutable History Transactions
// ------------------------------------------------------------
export const fridgeItems = pgTable(
  "fridge_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id").references(() => ingredients.id, {
      onDelete: "set null",
    }),
    itemName: varchar("item_name", { length: 140 }).notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => foodCategories.id, { onDelete: "restrict" }),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    storageLocation: varchar("storage_location", { length: 20 }).notNull().default("cooler"), // cooler | freezer | pantry
    purchasedDate: date("purchased_date").notNull(),
    expiryDate: date("expiry_date").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"), // active | consumed | wasted
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_fridge_household_status_expiry").on(t.householdId, t.status, t.expiryDate),
    check("chk_fridge_qty_non_negative", sql`${t.quantity} >= 0`),
  ]
);

export const inventoryTransactions = pgTable(
  "inventory_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    fridgeItemId: uuid("fridge_item_id").references(() => fridgeItems.id, {
      onDelete: "set null",
    }),
    ingredientId: uuid("ingredient_id").references(() => ingredients.id, {
      onDelete: "set null",
    }),
    categoryId: uuid("category_id").references(() => foodCategories.id, {
      onDelete: "set null",
    }),
    itemName: varchar("item_name", { length: 140 }).notNull(),
    txType: varchar("tx_type", { length: 20 }).notNull(), // purchase | consume | waste | adjust
    quantityDelta: numeric("quantity_delta", { precision: 12, scale: 3 }).notNull(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    actorId: uuid("actor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reason: varchar("reason", { length: 255 }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_inventory_tx_household_type_date").on(t.householdId, t.txType, t.occurredAt),
    index("idx_inventory_tx_household_date").on(t.householdId, t.occurredAt),
  ]
);

// ------------------------------------------------------------
// 5. Recipes & Meal Plans
// ------------------------------------------------------------
export const recipes = pgTable(
  "recipes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull(),
    instructions: text("instructions").notNull(),
    prepMinutes: integer("prep_minutes").notNull().default(30),
    servings: integer("servings").notNull().default(2),
    cuisineTags: text("cuisine_tags").array().notNull().default(sql`ARRAY['Việt Nam']::text[]`),
    allergenTags: text("allergen_tags").array().notNull().default(sql`ARRAY[]::text[]`),
    isSystem: boolean("is_system").notNull().default(false),
    isApproved: boolean("is_approved").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    cookCount: integer("cook_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_recipes_approved_cook_count").on(t.isApproved, t.cookCount),
    index("idx_recipes_created_by").on(t.createdBy),
  ]
);

export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id").references(() => ingredients.id, {
      onDelete: "set null",
    }),
    displayName: varchar("display_name", { length: 140 }).notNull(),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    isOptional: boolean("is_optional").notNull().default(false),
  },
  (t) => [
    index("idx_recipe_ingredients_recipe").on(t.recipeId),
    check("chk_recipe_qty_positive", sql`${t.quantity} > 0`),
  ]
);

export const favoriteRecipes = pgTable(
  "favorite_recipes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.recipeId] })]
);

export const mealPlans = pgTable(
  "meal_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    periodType: varchar("period_type", { length: 20 }).notNull().default("weekly"), // daily | weekly
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_meal_plans_household_dates").on(t.householdId, t.startDate, t.endDate)]
);

export const mealPlanEntries = pgTable(
  "meal_plan_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    mealPlanId: uuid("meal_plan_id")
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    mealDate: date("meal_date").notNull(),
    mealSlot: varchar("meal_slot", { length: 20 }).notNull(), // breakfast | lunch | dinner | snack
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    servings: integer("servings").notNull().default(2),
    isCooked: boolean("is_cooked").notNull().default(false),
    cookedAt: timestamp("cooked_at", { withTimezone: true }),
  },
  (t) => [index("idx_meal_entries_plan_date").on(t.mealPlanId, t.mealDate)]
);

// ------------------------------------------------------------
// 6. Notifications & AI Observability/Caching
// ------------------------------------------------------------
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 30 }).notNull(), // expiring_soon | expired | system
    title: varchar("title", { length: 160 }).notNull(),
    message: text("message").notNull(),
    refFridgeItemId: uuid("ref_fridge_item_id").references(() => fridgeItems.id, {
      onDelete: "cascade",
    }),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_notifications_household_read").on(t.householdId, t.isRead),
    index("idx_notifications_household_created").on(t.householdId, t.createdAt),
    uniqueIndex("uq_notifications_household_item_type").on(
      t.householdId,
      t.refFridgeItemId,
      t.type
    ),
  ]
);

export const householdAiProviders = pgTable(
  "household_ai_providers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    legacyRole: varchar("role", { length: 10 }), // retained to migrate earlier primary/backup configs
    displayName: varchar("display_name", { length: 80 }).notNull(),
    kind: varchar("kind", { length: 30 }).notNull(), // gemini | openai_compatible
    baseUrl: text("base_url"), // null với Gemini (dùng endpoint mặc định)
    model: varchar("model", { length: 120 }).notNull(),
    apiKeyCiphertext: text("api_key_ciphertext"), // AES-256-GCM envelope, không bao giờ trả về client
    apiKeyLast4: varchar("api_key_last4", { length: 4 }),
    enabled: boolean("enabled").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_ai_providers_household").on(t.householdId, t.displayName)]
);

export const householdAiProviderSelection = pgTable("household_ai_provider_selection", {
  householdId: uuid("household_id")
    .primaryKey()
    .references(() => households.id, { onDelete: "cascade" }),
  providerId: uuid("provider_id").references(() => householdAiProviders.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const aiRecommendationCache = pgTable(
  "ai_recommendation_cache",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    contextHash: varchar("context_hash", { length: 64 }).notNull(),
    responsePayload: jsonb("response_payload").notNull(),
    source: varchar("source", { length: 30 }).notNull(), // ai | fallback_rule_based
    providerKind: varchar("provider_kind", { length: 30 }), // gemini | openai_compatible | null (legacy)
    providerModel: varchar("provider_model", { length: 120 }),
    providerLabel: varchar("provider_label", { length: 80 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("uq_ai_cache_household_hash").on(t.householdId, t.contextHash)]
);

export const aiCallLogs = pgTable(
  "ai_call_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    source: varchar("source", { length: 30 }).notNull(), // ai | cache | fallback_rule_based
    providerKind: varchar("provider_kind", { length: 30 }),
    providerModel: varchar("provider_model", { length: 120 }),
    providerLabel: varchar("provider_label", { length: 80 }),
    latencyMs: integer("latency_ms").notNull(),
    isSuccess: boolean("is_success").notNull().default(true),
    errorCode: varchar("error_code", { length: 80 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_ai_call_logs_source").on(t.source),
    index("idx_ai_call_logs_success_created").on(t.isSuccess, t.createdAt),
  ]
);
