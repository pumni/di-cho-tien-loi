import { describe, expect, test } from "bun:test";
import { UnitConverter } from "@/lib/units";
import { normalizeText, daysUntil } from "@/lib/utils";
import { RecommendationPostProcessor } from "@/services/ai/post-processor";
import { MealRecommendationFacade } from "@/services/ai/facade";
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

    const facade = new MealRecommendationFacade(
      failingPrimary,
      mockFallback,
      undefined,
      { disablePersistence: true }
    );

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
});
