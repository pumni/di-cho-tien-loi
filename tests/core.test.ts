import { describe, expect, test } from "bun:test";
import { pickFallbackCategory, resolveIngredientCategory } from "@/lib/catalog";
import { handleApiError, parseUuid } from "@/lib/errors";
import { checkRateLimit, resetRateLimitBuckets } from "@/lib/rate-limit";
import { aggregateReportQuantities, formatQuantityBreakdown } from "@/lib/reports";
import {
  emitShoppingEvent,
  type ShoppingEvent,
  subscribeShoppingEvents,
} from "@/lib/shopping-events";
import { UnitConverter } from "@/lib/units";
import { daysUntil, normalizeText } from "@/lib/utils";
import { MealRecommendationFacade } from "@/services/ai/facade";
import { RecommendationPostProcessor } from "@/services/ai/post-processor";
import { buildRecommendationPrompt } from "@/services/ai/prompt-builder";
import type {
  FridgeContextItem,
  IRecommendationStrategy,
  RecommendationContext,
} from "@/services/ai/types";

describe("UnitConverter", () => {
  const converter = new UnitConverter();

  test("converts kg <-> g accurately", () => {
    expect(converter.canConvert("kg", "g")).toBe(true);
    expect(converter.convert(0.5, "kg", "g")).toBe(500);
    expect(converter.convert(250, "g", "kg")).toBe(0.25);
  });

  test("converts l <-> ml accurately", () => {
    expect(converter.canConvert("l", "ml")).toBe(true);
    expect(converter.convert(1.5, "l", "ml")).toBe(1500);
  });

  test("rejects incompatible dimensions", () => {
    expect(converter.canConvert("qua", "kg")).toBe(false);
    expect(() => converter.convert(2, "qua", "kg")).toThrow();
  });
});

describe("Utils", () => {
  test("normalizes Vietnamese text correctly", () => {
    expect(normalizeText("Đậu hũ sốt cà chua!")).toBe("dau hu sot ca chua");
  });

  test("calculates daysUntil relative to local date", () => {
    const now = new Date(2026, 11, 29);
    expect(daysUntil("2026-12-31", now)).toBe(2);
    expect(daysUntil("2026-12-28", now)).toBe(-1);
  });
});

describe("RecommendationPostProcessor", () => {
  const processor = new RecommendationPostProcessor();

  const fridge: FridgeContextItem[] = [
    {
      id: "1",
      itemName: "Cà chua",
      normalizedName: "ca chua",
      quantity: 400,
      unitCode: "g",
      expiryDate: "2026-12-30",
      daysLeft: 1,
      isExpiringSoon: true,
    },
    {
      id: "2",
      itemName: "Trứng gà",
      normalizedName: "trung ga",
      quantity: 6,
      unitCode: "qua",
      expiryDate: "2027-01-05",
      daysLeft: 7,
      isExpiringSoon: false,
    },
  ];

  test("parses JSON wrapped in markdown fences", () => {
    const raw = `\`\`\`json
    [{"title":"Trứng chiên","description":"Nhanh gọn","prepMinutes":15,"servings":2,"ingredients":[{"name":"Trứng gà","quantity":3,"unitCode":"qua"}],"steps":["Chiên trứng"],"allergenTags":[]}]
    \`\`\``;
    const parsed = processor.validateSchema(raw);
    expect(parsed.length).toBe(1);
    expect(parsed[0].title).toBe("Trứng chiên");
  });

  test("matches ingredients with unit conversion and flags expiring items", () => {
    const raw = [
      {
        title: "Trứng sốt cà chua",
        description: "Món cơm gia đình",
        prepMinutes: 15,
        servings: 2,
        ingredients: [
          { name: "Cà chua", quantity: 0.3, unitCode: "kg" },
          { name: "Trứng gà", quantity: 3, unitCode: "qua" },
          { name: "Hành lá", quantity: 1, unitCode: "bo" },
        ],
        steps: ["Xào cà chua với trứng"],
        allergenTags: [],
      },
    ];

    const matched = processor.matchWithFridge(raw, fridge);
    expect(matched[0].usesExpiringItems).toContain("Cà chua");
    expect(matched[0].availableIngredients.length).toBe(2);
    expect(matched[0].missingIngredients.length).toBe(1);
    expect(matched[0].missingIngredients[0].name).toBe("Hành lá");
  });

  test("filters out recipes violating hard allergy constraints", () => {
    const matched = processor.matchWithFridge(
      [
        {
          title: "Tôm rim tỏi",
          description: "Món hải sản",
          prepMinutes: 20,
          servings: 2,
          ingredients: [{ name: "Tôm tươi", quantity: 300, unitCode: "g" }],
          steps: ["Rim tôm"],
          allergenTags: ["hải sản"],
        },
        {
          title: "Trứng chiên cà chua",
          description: "Món an toàn",
          prepMinutes: 15,
          servings: 2,
          ingredients: [{ name: "Trứng gà", quantity: 3, unitCode: "qua" }],
          steps: ["Chiên trứng"],
          allergenTags: [],
        },
      ],
      fridge
    );

    const safe = processor.filterAllergies(matched, ["hải sản"]);
    expect(safe.length).toBe(1);
    expect(safe[0].title).toBe("Trứng chiên cà chua");
  });

  test("filters Vietnamese allergy aliases even when allergenTags is empty", () => {
    const matched = processor.matchWithFridge(
      [
        {
          title: "Canh chua tôm",
          description: "Nấu nhanh bữa tối",
          prepMinutes: 20,
          servings: 2,
          ingredients: [{ name: "Tôm sú", quantity: 250, unitCode: "g" }],
          steps: ["Nấu tôm"],
          allergenTags: [],
        },
        {
          title: "Canh rau ngót",
          description: "Thanh mát",
          prepMinutes: 15,
          servings: 2,
          ingredients: [{ name: "Rau ngót", quantity: 1, unitCode: "bo" }],
          steps: ["Nấu canh"],
          allergenTags: [],
        },
      ],
      fridge
    );

    const safe = processor.filterAllergies(matched, ["hải sản"]);
    expect(safe.length).toBe(1);
    expect(safe[0].title).toBe("Canh rau ngót");
  });

  test("aggregates multiple fridge batches and computes proportional matchRatio", () => {
    const multiBatchFridge: FridgeContextItem[] = [
      {
        id: "b1",
        itemName: "Cà chua",
        normalizedName: "ca chua",
        quantity: 200,
        unitCode: "g",
        expiryDate: "2026-12-30",
        daysLeft: 1,
        isExpiringSoon: true,
      },
      {
        id: "b2",
        itemName: "Cà chua",
        normalizedName: "ca chua",
        quantity: 0.3,
        unitCode: "kg",
        expiryDate: "2027-01-03",
        daysLeft: 5,
        isExpiringSoon: false,
      },
    ];

    const matched = processor.matchWithFridge(
      [
        {
          title: "Sốt cà chua",
          description: "Test gộp nhiều lô",
          prepMinutes: 15,
          servings: 2,
          ingredients: [
            { name: "Cà chua", quantity: 500, unitCode: "g" },
            { name: "Hành tây", quantity: 200, unitCode: "g" },
          ],
          steps: ["Xào cà chua"],
          allergenTags: [],
        },
      ],
      multiBatchFridge
    );

    expect(matched[0].availableIngredients.length).toBe(1);
    expect(matched[0].missingIngredients.length).toBe(1);
    expect(matched[0].missingIngredients[0].name).toBe("Hành tây");
    expect(matched[0].usesExpiringItems).toContain("Cà chua");
    expect(matched[0].matchRatio).toBe(0.5);
  });
});

describe("Catalog category resolution", () => {
  const categories = [
    { id: "cat-veg", slug: "rau-cu-qua" },
    { id: "cat-meat", slug: "thit-gia-cam" },
    { id: "cat-seafood", slug: "thuy-hai-san" },
    { id: "cat-dry", slug: "do-kho-tinh-bot" },
  ];
  const catalogIngredients = [
    {
      id: "ing-tomato",
      normalizedName: "ca chua",
      categoryId: "cat-veg",
      aliases: ["ca chua bi"],
    },
    {
      id: "ing-pork",
      normalizedName: "thit heo xay",
      categoryId: "cat-meat",
      aliases: ["thit bam"],
    },
    {
      id: "ing-shrimp",
      normalizedName: "tom tuoi",
      categoryId: "cat-seafood",
      aliases: ["tom"],
    },
  ];

  test("picks do-kho-tinh-bot as fallback before first category", () => {
    expect(pickFallbackCategory(categories)?.id).toBe("cat-dry");
    expect(pickFallbackCategory([{ id: "c1", slug: "khac" }, ...categories])?.id).toBe("c1");
    expect(pickFallbackCategory([])).toBeNull();
  });

  test("resolves exact ID, alias, partial match, and fallback", () => {
    expect(resolveIngredientCategory("Khác", "ing-tomato", catalogIngredients, "cat-dry")).toEqual({
      ingredientId: "ing-tomato",
      categoryId: "cat-veg",
    });
    expect(resolveIngredientCategory("Thịt băm", null, catalogIngredients, "cat-dry")).toEqual({
      ingredientId: "ing-pork",
      categoryId: "cat-meat",
    });
    expect(resolveIngredientCategory("Tôm sú", null, catalogIngredients, "cat-dry")).toEqual({
      ingredientId: "ing-shrimp",
      categoryId: "cat-seafood",
    });
    expect(resolveIngredientCategory("Gia vị bí mật", null, catalogIngredients, "cat-dry")).toEqual(
      { ingredientId: null, categoryId: "cat-dry" }
    );
  });
});

describe("Rate limiter", () => {
  test("allows requests within window and blocks excess with retryAfterSeconds", () => {
    resetRateLimitBuckets();
    const base = 1_000_000;
    expect(checkRateLimit("ai:test", 2, 10_000, base).allowed).toBe(true);
    expect(checkRateLimit("ai:test", 2, 10_000, base + 1000).allowed).toBe(true);
    const blocked = checkRateLimit("ai:test", 2, 10_000, base + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(8);
    expect(checkRateLimit("ai:test", 2, 10_000, base + 10_001).allowed).toBe(true);
  });
});

describe("Report quantity aggregation", () => {
  test("converts mass to kg, volume to liters, and sums count units", () => {
    const q = aggregateReportQuantities([
      { txType: "purchase", quantityDelta: "500", unitCode: "g", unitDimension: "mass" },
      { txType: "purchase", quantityDelta: "1.2", unitCode: "kg", unitDimension: "mass" },
      { txType: "purchase", quantityDelta: "250", unitCode: "ml", unitDimension: "volume" },
      { txType: "consume", quantityDelta: "4", unitCode: "qua", unitDimension: "count" },
      { txType: "waste", quantityDelta: "200", unitCode: "g", unitDimension: "mass" },
      { txType: "adjust", quantityDelta: "100", unitCode: "g", unitDimension: "mass" },
    ]);

    expect(q.purchase).toEqual({ massKg: 1.7, volumeL: 0.25, countUnits: 0 });
    expect(q.consume).toEqual({ massKg: 0, volumeL: 0, countUnits: 4 });
    expect(q.waste).toEqual({ massKg: 0.2, volumeL: 0, countUnits: 0 });
    expect(formatQuantityBreakdown(q.purchase)).toBe("1.7 kg · 0.25 lít");
  });
});

describe("Shopping SSE event bus", () => {
  test("delivers events only to subscribed household and cleans up on unsubscribe", () => {
    const received: ShoppingEvent[] = [];
    const unsubscribe = subscribeShoppingEvents("hh-1", (e) => received.push(e));

    emitShoppingEvent("hh-2", "lists_changed");
    emitShoppingEvent("hh-1", "list_updated", "list-abc");
    unsubscribe();
    emitShoppingEvent("hh-1", "lists_changed");

    expect(received.length).toBe(1);
    expect(received[0].type).toBe("list_updated");
    expect(received[0].listId).toBe("list-abc");
  });
});

describe("Error helpers", () => {
  test("parseUuid accepts valid UUID and rejects invalid input", () => {
    const valid = "11111111-1111-4111-8111-111111111111";
    expect(parseUuid(valid)).toBe(valid);
    expect(() => parseUuid("not-a-uuid")).toThrow();
  });

  test("handleApiError maps PostgreSQL error codes to 400/409", () => {
    expect(handleApiError({ code: "22P02" }).status).toBe(400);
    expect(handleApiError({ code: "23505" }).status).toBe(409);
    expect(handleApiError({ cause: { code: "23503" } }).status).toBe(409);
  });
});

describe("MealRecommendationFacade fallback behavior", () => {
  test("falls back to rule-based strategy when primary AI fails", async () => {
    const failingPrimary: IRecommendationStrategy = {
      name: "gemini",
      async recommend() {
        throw new Error("GEMINI_TIMEOUT");
      },
    };

    const mockFallback: IRecommendationStrategy = {
      name: "fallback_rule_based",
      async recommend() {
        return [
          {
            title: "Trứng chiên cà chua",
            description: "Công thức fallback an toàn",
            prepMinutes: 15,
            servings: 2,
            ingredients: [{ name: "Cà chua", quantity: 200, unitCode: "g" }],
            steps: ["Chiên trứng với cà chua"],
            allergenTags: [],
          },
        ];
      },
    };

    const facade = new MealRecommendationFacade(failingPrimary, mockFallback, undefined, {
      disablePersistence: true,
    });

    const context: RecommendationContext = {
      householdId: "00000000-0000-0000-0000-000000000001",
      fridgeItems: [
        {
          id: "f1",
          itemName: "Cà chua",
          normalizedName: "ca chua",
          quantity: 400,
          unitCode: "g",
          expiryDate: "2026-12-30",
          daysLeft: 1,
          isExpiringSoon: true,
        },
      ],
      servings: 2,
      maxPrepMinutes: 30,
      cuisinePreference: "Việt Nam",
      prioritizeExpiring: true,
      allergies: [],
    };

    const result = await facade.getRecommendations(context, null, true);
    expect(result.source).toBe("fallback_rule_based");
    expect(result.notice).toContain("tạm thời không khả dụng");
    expect(result.suggestions.length).toBe(1);
    expect(result.suggestions[0].usesExpiringItems).toContain("Cà chua");
  });

  test("includes dietType in prompt and context hash", () => {
    const baseContext: RecommendationContext = {
      householdId: "00000000-0000-0000-0000-000000000001",
      fridgeItems: [
        {
          id: "f1",
          itemName: "Đậu hũ",
          normalizedName: "dau hu",
          quantity: 2,
          unitCode: "hop",
          expiryDate: "2026-12-30",
          daysLeft: 1,
          isExpiringSoon: true,
        },
      ],
      servings: 2,
      maxPrepMinutes: 30,
      cuisinePreference: "Việt Nam",
      dietType: "vegetarian",
      prioritizeExpiring: true,
      allergies: [],
    };

    const prompt = buildRecommendationPrompt(baseContext);
    expect(prompt).toContain("Chế độ ăn / dinh dưỡng");
    expect(prompt).toContain("Ăn chay");

    const facade = new MealRecommendationFacade(undefined, undefined, undefined, {
      disablePersistence: true,
    });
    const vegHash = facade.buildContextHash(baseContext);
    const balancedHash = facade.buildContextHash({ ...baseContext, dietType: "balanced" });
    expect(vegHash).not.toBe(balancedHash);
  });
});
