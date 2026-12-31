import { describe, expect, test } from "bun:test";
import {
  decryptSecret,
  encryptSecret,
  getSecretLast4,
  isSecretUsingCurrentKey,
  maskSecret,
} from "@/lib/ai-key-crypto";
import {
  pickFallbackCategory,
  resolveIngredientCategory,
  suggestStorageLocation,
} from "@/lib/catalog";
import { handleApiError, parseUuid } from "@/lib/errors";
import { buildCatalogAliasIndex, ingredientsMatch } from "@/lib/ingredient-matcher";
import { checkRateLimit, resetRateLimitBuckets } from "@/lib/rate-limit";
import {
  aggregateReportQuantities,
  computeWasteRateByDimension,
  formatQuantityBreakdown,
  formatWasteRateBreakdown,
} from "@/lib/reports";
import {
  emitShoppingEvent,
  type ShoppingEvent,
  subscribeShoppingEvents,
} from "@/lib/shopping-events";
import { isBlockedIp, UnsafeUrlError, validateOutboundUrl } from "@/lib/ssrf";
import { UnitConverter } from "@/lib/units";
import { daysUntil, normalizeText } from "@/lib/utils";
import {
  computeMissingIngredientsFromPool,
  planFifoDeductionsFromPool,
} from "@/modules/meal-plan/calculator";
import { findAllergyConflicts, normalizeAllergies } from "@/services/ai/allergies";
import { MealRecommendationFacade } from "@/services/ai/facade";
import { RecommendationPostProcessor } from "@/services/ai/post-processor";
import { buildRecommendationPromptParts } from "@/services/ai/prompt-builder";
import {
  getProviderErrorMessage,
  mapHttpStatusToProviderError,
  ProviderError,
} from "@/services/ai/provider-errors";
import { createProviderStrategy } from "@/services/ai/provider-factory";
import {
  buildOpenAICompatibleEndpoint,
  extractOpenAIContent,
} from "@/services/ai/strategies/openai-compatible.strategy";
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

  test("supports dynamic conversion rules from DB and reciprocal lookup", () => {
    const dyn = new UnitConverter(
      [{ fromCode: "chai", toCode: "ml", factor: 500 }],
      [
        { code: "chai", dimension: "volume" },
        { code: "ml", dimension: "volume" },
      ]
    );
    expect(dyn.canConvert("chai", "ml")).toBe(true);
    expect(dyn.convert(2, "chai", "ml")).toBe(1000);
    expect(dyn.convert(250, "ml", "chai")).toBe(0.5);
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

  test("suggests storage location based on category slug", () => {
    expect(suggestStorageLocation("gia-vi")).toBe("pantry");
    expect(suggestStorageLocation("do-kho-tinh-bot")).toBe("pantry");
    expect(suggestStorageLocation("thuy-hai-san")).toBe("freezer");
    expect(suggestStorageLocation("rau-cu-qua")).toBe("cooler");
    expect(suggestStorageLocation(null)).toBe("cooler");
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

    const rates = computeWasteRateByDimension(q);
    expect(rates).toEqual({ massPct: 11.8, volumePct: 0, countPct: null });
    expect(formatWasteRateBreakdown(rates)).toBe("KL 11.8% · TT 0%");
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

describe("AI provider configuration helpers", () => {
  const encryptionKey = "unit-test-ai-config-encryption-key-0123456789";

  test("encrypts provider keys with authenticated encryption and masks them for display", () => {
    const apiKey = "provider-secret-123456";
    const encrypted = encryptSecret(apiKey, encryptionKey);

    expect(encrypted).not.toContain(apiKey);
    expect(encrypted.split(":")).toHaveLength(5);
    expect(isSecretUsingCurrentKey(encrypted)).toBe(true);
    expect(decryptSecret(encrypted, encryptionKey)).toBe(apiKey);
    expect(getSecretLast4(apiKey)).toBe("3456");
    expect(maskSecret("3456")).toBe("••••••••3456");
    expect(() => decryptSecret(encrypted, `${encryptionKey}-wrong`)).toThrow();
  });

  test("blocks internal and metadata destinations but accepts a public HTTPS endpoint", () => {
    expect(isBlockedIp("127.0.0.1")).toBe(true);
    expect(isBlockedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedIp("100.100.100.200")).toBe(true);
    expect(isBlockedIp("fd00:0ec2:0000:0000:0000:0000:0000:0254", true)).toBe(true);
    expect(isBlockedIp("8.8.8.8")).toBe(false);
    expect(() => validateOutboundUrl("http://example.com", { allowPrivate: false })).toThrow(
      UnsafeUrlError
    );
    expect(() =>
      validateOutboundUrl("https://user:pass@example.com", { allowPrivate: false })
    ).toThrow(UnsafeUrlError);
    expect(() =>
      validateOutboundUrl("https://metadata.google.internal", { allowPrivate: true })
    ).toThrow(UnsafeUrlError);
    expect(
      validateOutboundUrl("http://ollama.internal:11434", { allowPrivate: true }).hostname
    ).toBe("ollama.internal");
    expect(validateOutboundUrl("https://api.example.com/v1", { allowPrivate: false }).host).toBe(
      "api.example.com"
    );
  });

  test("builds OpenAI-compatible endpoints and reads supported content shapes", () => {
    expect(buildOpenAICompatibleEndpoint("https://api.example.com/v1/")).toBe(
      "https://api.example.com/v1/chat/completions"
    );
    expect(buildOpenAICompatibleEndpoint("https://api.example.com/v1/chat/completions")).toBe(
      "https://api.example.com/v1/chat/completions"
    );
    expect(
      extractOpenAIContent({ choices: [{ message: { content: '{"suggestions":[]}' } }] })
    ).toBe('{"suggestions":[]}');
    expect(
      extractOpenAIContent({
        choices: [{ message: { content: [{ text: "one" }, { text: "two" }] } }],
      })
    ).toBe("one\ntwo");
  });

  test("creates a strategy with provider metadata without exposing its key", () => {
    const strategy = createProviderStrategy({
      kind: "openai_compatible",
      model: "demo-model",
      baseUrl: "https://api.example.com/v1",
      apiKey: "provider-secret",
      displayName: "Demo endpoint",
      configId: "internal-config-id",
      allowPrivateEndpoints: false,
    });

    expect(strategy.metadata).toMatchObject({
      kind: "openai_compatible",
      model: "demo-model",
      displayName: "Demo endpoint",
      configId: "internal-config-id",
    });
    expect(JSON.stringify(strategy.metadata)).not.toContain("provider-secret");
  });

  test("explains that a Gemini 404 can mean the model ID is not available", () => {
    const error = mapHttpStatusToProviderError(404);

    expect(error.code).toBe("PROVIDER_MODEL_NOT_FOUND");
    expect(getProviderErrorMessage(error)).toContain("model ID chính xác");
  });

  test("maps Gemini location restrictions to a region error", () => {
    const error = mapHttpStatusToProviderError(
      400,
      '{"error":{"code":400,"message":"User location is not supported for the API use.","status":"FAILED_PRECONDITION"}}'
    );

    expect(error.code).toBe("PROVIDER_REGION_UNSUPPORTED");
    expect(getProviderErrorMessage(error)).toContain("khu vực");
  });
});

describe("MealRecommendationFacade fallback behavior", () => {
  test("validates OpenAI-compatible suggestions wrapped in a JSON object", () => {
    const result = new RecommendationPostProcessor().validateSchema(
      JSON.stringify({
        suggestions: [
          {
            title: "Trứng chiên",
            description: "Món ăn nhanh",
            prepMinutes: 10,
            servings: 2,
            ingredients: [{ name: "Trứng", quantity: 2, unitCode: "qua" }],
            steps: ["Đánh trứng rồi chiên"],
          },
        ],
      })
    );
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Trứng chiên");
  });

  test("falls back to rule-based strategy when the selected AI provider fails", async () => {
    const failingPrimary: IRecommendationStrategy = {
      metadata: { kind: "gemini", model: "test-model", displayName: "Gemini test" },
      async recommend() {
        throw new ProviderError("PROVIDER_TIMEOUT", "Provider timeout");
      },
    };

    const mockFallback = {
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
    expect(result.notice).toContain("phản hồi quá thời gian chờ");
    expect(result.suggestions.length).toBe(1);
    expect(result.suggestions[0].usesExpiringItems).toContain("Cà chua");
  });

  test("retries once with feedback when all AI suggestions violate allergies, then falls back if still unsafe", async () => {
    let calls = 0;
    const provider: IRecommendationStrategy = {
      metadata: {
        kind: "gemini",
        model: "test-model",
        displayName: "Gemini (mặc định hệ thống)",
      },
      async recommend(_ctx, options) {
        calls += 1;
        if (calls === 2) {
          expect(options?.feedback).toContain("đậu phộng");
        }
        return [
          {
            title: `Món đậu phộng ${calls}`,
            description: "Gợi ý có thành phần dị ứng",
            prepMinutes: 15,
            servings: 2,
            ingredients: [{ name: "Đậu phộng", quantity: 20, unitCode: "g" }],
            steps: ["Rang đậu phộng"],
            allergenTags: ["đậu phộng"],
          },
        ];
      },
    };
    const fallbackStrategy = {
      async recommend() {
        return [
          {
            title: "Canh bí xanh",
            description: "Công thức an toàn",
            prepMinutes: 15,
            servings: 2,
            ingredients: [{ name: "Bí xanh", quantity: 200, unitCode: "g" }],
            steps: ["Nấu bí xanh"],
            allergenTags: [],
          },
        ];
      },
    };
    const facade = new MealRecommendationFacade(provider, fallbackStrategy, undefined, {
      disablePersistence: true,
    });

    const result = await facade.getRecommendations(
      {
        householdId: "00000000-0000-0000-0000-000000000001",
        fridgeItems: [],
        servings: 2,
        maxPrepMinutes: 30,
        cuisinePreference: "Việt Nam",
        prioritizeExpiring: true,
        allergies: ["đậu phộng"],
      },
      null,
      true
    );

    expect(calls).toBe(2);
    expect(result.source).toBe("fallback_rule_based");
    expect(result.retriedForAllergy).toBe(true);
    expect(result.filteredSuggestions).toHaveLength(2);
    expect(result.notice).toContain("bộ lọc dị ứng loại bỏ");
    expect(result.notice).not.toContain("((");
    expect(result.notice).not.toContain("tạm thời không khả dụng");
    expect(result.suggestions.map((suggestion) => suggestion.title)).toEqual(["Canh bí xanh"]);
  });

  test("returns AI result when retry succeeds or when only part of suggestions violate allergies", async () => {
    let calls = 0;
    const retryingProvider: IRecommendationStrategy = {
      metadata: { kind: "gemini", model: "test-model", displayName: "Gemini test" },
      async recommend(_ctx, options) {
        calls += 1;
        if (calls === 1) {
          return [
            {
              title: "Trứng chiên nước mắm",
              description: "Bị loại vì nước mắm",
              prepMinutes: 15,
              servings: 2,
              ingredients: [
                { name: "Trứng gà", quantity: 2, unitCode: "qua" },
                { name: "Nước mắm", quantity: 1, unitCode: "muong" },
              ],
              steps: ["Đánh trứng với nước mắm rồi chiên sơ"],
              allergenTags: [],
            },
          ];
        }
        expect(options?.feedback).toContain("nước mắm");
        return [
          {
            title: "Trứng chiên muối tiêu",
            description: "An toàn sau khi điều chỉnh",
            prepMinutes: 15,
            servings: 2,
            ingredients: [{ name: "Trứng gà", quantity: 2, unitCode: "qua" }],
            steps: ["Đánh trứng với muối tiêu rồi chiên sơ cho vàng mặt"],
            allergenTags: [],
          },
        ];
      },
    };
    const facade = new MealRecommendationFacade(retryingProvider, undefined, undefined, {
      disablePersistence: true,
    });

    const retried = await facade.getRecommendations(
      {
        householdId: "00000000-0000-0000-0000-000000000001",
        fridgeItems: [],
        servings: 2,
        maxPrepMinutes: 30,
        cuisinePreference: "Việt Nam",
        prioritizeExpiring: true,
        allergies: ["hải sản"],
      },
      null,
      true
    );

    expect(retried.source).toBe("ai");
    expect(retried.retriedForAllergy).toBe(true);
    expect(retried.suggestions.map((s) => s.title)).toEqual(["Trứng chiên muối tiêu"]);
    expect(retried.filteredSuggestions).toHaveLength(1);
    expect(retried.filteredSuggestions[0].matchedAllergies).toEqual(["hải sản"]);
    expect(retried.notice).toContain("tự động điều chỉnh");
  });

  test("builds rich prompt parts separating allergenic fridge items and expanding Vietnamese aliases", () => {
    const baseContext: RecommendationContext = {
      householdId: "00000000-0000-0000-0000-000000000001",
      fridgeItems: [
        {
          id: "f1",
          itemName: "Đậu hũ",
          normalizedName: "dau hu",
          quantity: 2,
          unitCode: "hop",
          storageLocation: "cooler",
          expiryDate: "2026-12-30",
          daysLeft: 1,
          isExpiringSoon: true,
        },
        {
          id: "f2",
          itemName: "Nước mắm",
          normalizedName: "nuoc mam",
          quantity: 500,
          unitCode: "ml",
          storageLocation: "pantry",
          expiryDate: "2027-05-01",
          daysLeft: 120,
          isExpiringSoon: false,
        },
      ],
      servings: 2,
      maxPrepMinutes: 30,
      cuisinePreference: "Việt Nam",
      dietType: "vegetarian",
      prioritizeExpiring: true,
      allergies: ["Hải sản", "hải sản"],
      recentMealTitles: ["Trứng chiên cà chua"],
      favoriteRecipeTitles: ["Đậu hũ chiên sả ớt"],
    };

    const { systemInstruction, userPrompt } = buildRecommendationPromptParts(baseContext, {
      feedback: "Tránh nước mắm hoàn toàn.",
    });
    expect(normalizeAllergies(baseContext.allergies)).toEqual(["Hải sản"]);
    expect(systemInstruction).toContain("nước mắm");
    expect(userPrompt).toContain("Chế độ ăn / dinh dưỡng");
    expect(userPrompt).toContain("Ăn chay");
    expect(userPrompt).toContain("mắm ruốc");
    expect(userPrompt).toContain("Trứng chiên cà chua");
    expect(userPrompt).toContain("Đậu hũ chiên sả ớt");
    expect(userPrompt).toContain("Tránh nước mắm hoàn toàn.");
    // Nguyên liệu dị ứng trong tủ lạnh không được liệt kê trong danh sách nguyên liệu khả dụng.
    expect(userPrompt).not.toContain("- Nước mắm: 500 ml");
    expect(userPrompt).toContain("- Đậu hũ: 2 hop");

    const facade = new MealRecommendationFacade(undefined, undefined, undefined, {
      disablePersistence: true,
    });
    const vegHash = facade.buildContextHash(baseContext);
    const balancedHash = facade.buildContextHash({ ...baseContext, dietType: "balanced" });
    expect(vegHash).not.toBe(balancedHash);

    const firstProviderHash = new MealRecommendationFacade(
      {
        metadata: { kind: "gemini", model: "model-a", displayName: "Gemini của ứng dụng" },
        async recommend() {
          return [];
        },
      },
      undefined,
      undefined,
      { disablePersistence: true }
    ).buildContextHash(baseContext);
    const secondProviderHash = new MealRecommendationFacade(
      {
        metadata: { kind: "openai_compatible", model: "model-b", displayName: "Custom provider" },
        async recommend() {
          return [];
        },
      },
      undefined,
      undefined,
      { disablePersistence: true }
    ).buildContextHash(baseContext);
    expect(firstProviderHash).not.toBe(secondProviderHash);
  });

  test("respects user-configured maxSuggestions in prompt, context hash, and output cap", async () => {
    const provider: IRecommendationStrategy = {
      metadata: { kind: "gemini", model: "test-model", displayName: "Gemini test" },
      async recommend() {
        return [1, 2, 3, 4].map((n) => ({
          title: `Món an toàn ${n}`,
          description: "Gợi ý thử số lượng món",
          prepMinutes: 20,
          servings: 2,
          ingredients: [{ name: "Trứng gà", quantity: 2, unitCode: "qua" }],
          steps: ["Chế biến đơn giản"],
          allergenTags: [],
        }));
      },
    };
    const facade = new MealRecommendationFacade(provider, undefined, undefined, {
      disablePersistence: true,
    });
    const baseContext: RecommendationContext = {
      householdId: "00000000-0000-0000-0000-000000000001",
      fridgeItems: [],
      servings: 2,
      maxPrepMinutes: 30,
      maxSuggestions: 2,
      cuisinePreference: "Việt Nam",
      prioritizeExpiring: true,
      allergies: ["hải sản"],
    };

    const { systemInstruction } = buildRecommendationPromptParts(baseContext);
    expect(systemInstruction).toContain("Đề xuất 3 món ăn khác nhau");
    expect(systemInstruction).toContain("tối đa 2 món");
    expect(facade.buildContextHash(baseContext)).not.toBe(
      facade.buildContextHash({ ...baseContext, maxSuggestions: 4 })
    );

    const res = await facade.getRecommendations(baseContext, null, true);
    expect(res.source).toBe("ai");
    expect(res.suggestions).toHaveLength(2);
  });

  test("returns selected provider metadata without exposing internal identifiers", async () => {
    const fallbackStrategy = {
      async recommend() {
        throw new Error("Fallback should not be called after provider success");
      },
    };
    const selectedProvider: IRecommendationStrategy = {
      metadata: {
        kind: "openai_compatible",
        model: "custom-model",
        displayName: "Gia đình dùng",
        configId: "internal-config-id",
      },
      async recommend() {
        return [
          {
            title: "Trứng chiên",
            description: "Món ăn nhanh",
            prepMinutes: 10,
            servings: 2,
            ingredients: [{ name: "Trứng", quantity: 2, unitCode: "qua" }],
            steps: ["Đánh trứng rồi chiên"],
            allergenTags: [],
          },
        ];
      },
    };
    const context: RecommendationContext = {
      householdId: "00000000-0000-0000-0000-000000000001",
      fridgeItems: [],
      servings: 2,
      maxPrepMinutes: 30,
      cuisinePreference: "Việt Nam",
      prioritizeExpiring: true,
      allergies: [],
    };

    const facade = new MealRecommendationFacade(selectedProvider, fallbackStrategy, undefined, {
      disablePersistence: true,
    });
    const result = await facade.getRecommendations(context, null, true);

    expect(result.source).toBe("ai");
    expect(result.provider).toEqual({
      kind: "openai_compatible",
      model: "custom-model",
      displayName: "Gia đình dùng",
    });
    expect(JSON.stringify(result)).not.toContain("internal-config-id");
  });

  test("uses the rule-based fallback with a clear notice when no provider is configured", async () => {
    const fallbackStrategy = {
      async recommend() {
        return [
          {
            title: "Trứng chiên",
            description: "Món ăn nhanh",
            prepMinutes: 10,
            servings: 2,
            ingredients: [{ name: "Trứng", quantity: 2, unitCode: "qua" }],
            steps: ["Đánh trứng rồi chiên"],
            allergenTags: [],
          },
        ];
      },
    };
    const facade = new MealRecommendationFacade(null, fallbackStrategy, undefined, {
      disablePersistence: true,
    });
    const result = await facade.getRecommendations(
      {
        householdId: "00000000-0000-0000-0000-000000000001",
        fridgeItems: [],
        servings: 2,
        maxPrepMinutes: 30,
        cuisinePreference: "Việt Nam",
        prioritizeExpiring: true,
        allergies: [],
      },
      null,
      true
    );

    expect(result.source).toBe("fallback_rule_based");
    expect(result.notice).toContain("Chưa có nhà cung cấp AI khả dụng");
  });
});

describe("ingredientsMatch & catalog alias resolution", () => {
  const index = buildCatalogAliasIndex([
    { id: "ing-pork", normalizedName: "thit heo xay", aliases: ["thit bam", "thit lon xay"] },
    { id: "ing-tomato", normalizedName: "ca chua", aliases: ["ca chua bi"] },
    { id: "ing-carrot", normalizedName: "ca rot", aliases: [] },
    { id: "ing-garlic", normalizedName: "toi", aliases: [] },
    { id: "ing-fish", normalizedName: "ca loc", aliases: ["ca qua"] },
  ]);

  test("prevents false positives like 'Cá' vs 'Cà rốt', 'Tỏi' vs 'Bột tỏi', 'Cà chua' vs 'Sốt cà chua'", () => {
    expect(ingredientsMatch({ name: "Cá" }, { name: "Cà rốt" }, index)).toBe(false);
    expect(ingredientsMatch({ name: "Tỏi" }, { name: "Bột tỏi" }, index)).toBe(false);
    expect(ingredientsMatch({ name: "Cà chua" }, { name: "Sốt cà chua" }, index)).toBe(false);
    expect(ingredientsMatch({ name: "Hành" }, { name: "Hành lá" }, index)).toBe(false);
  });

  test("matches aliases and prioritizes explicit ingredientId", () => {
    expect(ingredientsMatch({ name: "Thịt heo xay" }, { name: "Thịt băm" }, index)).toBe(true);
    expect(
      ingredientsMatch(
        { ingredientId: "ing-pork", name: "Thịt nạc" },
        { ingredientId: "ing-pork", name: "Thịt băm" },
        index
      )
    ).toBe(true);
    expect(
      ingredientsMatch(
        { ingredientId: "ing-tomato", name: "Cà chua" },
        { ingredientId: "ing-carrot", name: "Cà chua" },
        index
      )
    ).toBe(false);
  });
});

describe("MealPlan calculator (missing & FIFO deductions)", () => {
  const now = new Date(2026, 11, 29);
  const index = buildCatalogAliasIndex([
    { id: "ing-pork", normalizedName: "thit heo xay", aliases: ["thit bam"] },
    { id: "ing-tomato", normalizedName: "ca chua", aliases: ["ca chua bi"] },
  ]);

  test("merges 500 g + 0.5 kg against a single 600 g fridge pool without double counting", () => {
    const missing = computeMissingIngredientsFromPool({
      now,
      catalogIndex: index,
      entries: [
        { recipeId: "r1", servings: 2, recipeServings: 2 },
        { recipeId: "r2", servings: 2, recipeServings: 2 },
      ],
      recipeIngredients: [
        {
          recipeId: "r1",
          ingredientId: "ing-pork",
          displayName: "Thịt heo xay",
          quantity: 500,
          unitId: "u-g",
          unitCode: "g",
          unitLabel: "g",
          unitDimension: "mass",
        },
        {
          recipeId: "r2",
          ingredientId: null,
          displayName: "Thịt băm",
          quantity: 0.5,
          unitId: "u-kg",
          unitCode: "kg",
          unitLabel: "kg",
          unitDimension: "mass",
        },
        {
          recipeId: "r2",
          displayName: "Hành phi",
          quantity: 10,
          unitId: "u-g",
          unitCode: "g",
          unitLabel: "g",
          unitDimension: "mass",
          isOptional: true,
        },
      ],
      fridgeItems: [
        {
          id: "f1",
          ingredientId: "ing-pork",
          itemName: "Thịt heo xay",
          quantity: 600,
          unitCode: "g",
          unitLabel: "g",
          expiryDate: "2026-12-31",
        },
      ],
    });

    expect(missing.length).toBe(1);
    expect(missing[0].missingQty).toBe(400);
    expect(missing[0].unitCode).toBe("g");
  });

  test("excludes expired fridge items from missing count and FIFO auto-deduction, emitting warnings", () => {
    const fridge = [
      {
        id: "f-expired",
        ingredientId: "ing-tomato",
        itemName: "Cà chua",
        quantity: 300,
        unitCode: "g",
        unitLabel: "g",
        expiryDate: "2026-12-28",
      },
      {
        id: "f-fresh",
        ingredientId: "ing-tomato",
        itemName: "Cà chua",
        quantity: 200,
        unitCode: "g",
        unitLabel: "g",
        expiryDate: "2027-01-02",
      },
      {
        id: "f-sauce",
        ingredientId: null,
        itemName: "Sốt cà chua",
        quantity: 500,
        unitCode: "g",
        unitLabel: "g",
        expiryDate: "2027-01-01",
      },
    ];

    const missing = computeMissingIngredientsFromPool({
      now,
      catalogIndex: index,
      entries: [{ recipeId: "r1", servings: 2, recipeServings: 2 }],
      recipeIngredients: [
        {
          recipeId: "r1",
          ingredientId: "ing-tomato",
          displayName: "Cà chua",
          quantity: 300,
          unitId: "u-g",
          unitCode: "g",
          unitLabel: "g",
          unitDimension: "mass",
        },
      ],
      fridgeItems: fridge,
    });
    expect(missing.length).toBe(1);
    expect(missing[0].inFridgeQty).toBe(200);
    expect(missing[0].missingQty).toBe(100);

    const { deductions, expiredWarnings } = planFifoDeductionsFromPool({
      now,
      catalogIndex: index,
      scale: 1,
      recipeIngredients: [
        {
          ingredientId: "ing-tomato",
          displayName: "Cà chua",
          quantity: 300,
          unitCode: "g",
        },
      ],
      fridgeItems: fridge,
    });

    expect(deductions.length).toBe(1);
    expect(deductions[0].fridgeItemId).toBe("f-fresh");
    expect(deductions[0].deductQty).toBe(200);
    expect(expiredWarnings.length).toBe(1);
    expect(expiredWarnings[0].fridgeItemId).toBe("f-expired");
  });
});

describe("AI PostProcessor hardening (steps allergy & unit mismatch)", () => {
  const processor = new RecommendationPostProcessor();

  test("marks incompatible units as unit_mismatch instead of 100% available", () => {
    const matched = processor.matchWithFridge(
      [
        {
          title: "Canh chua dứa",
          description: "Món canh",
          prepMinutes: 20,
          servings: 2,
          ingredients: [{ name: "Dứa", quantity: 500, unitCode: "g" }],
          steps: ["Nấu canh"],
          allergenTags: [],
        },
      ],
      [
        {
          id: "f1",
          itemName: "Dứa",
          normalizedName: "dua",
          quantity: 1,
          unitCode: "qua",
          expiryDate: "2026-12-31",
          daysLeft: 2,
          isExpiringSoon: true,
        },
      ]
    );

    expect(matched[0].availableIngredients[0].availabilityStatus).toBe("unit_mismatch");
    expect(matched[0].matchRatio).toBeLessThan(1);
  });

  test("filters allergens mentioned in steps or fish names without false positives on 'Cà rốt'/'Cà chua'", () => {
    const matched = processor.matchWithFridge(
      [
        {
          title: "Rau xào",
          description: "Món rau nhanh",
          prepMinutes: 10,
          servings: 2,
          ingredients: [{ name: "Cà rốt", quantity: 200, unitCode: "g" }],
          steps: ["Xào chín rồi nêm 1 muỗng nước mắm"],
          allergenTags: [],
        },
        {
          title: "Cá lóc kho tộ",
          description: "Đậm đà",
          prepMinutes: 30,
          servings: 2,
          ingredients: [{ name: "Cá lóc", quantity: 400, unitCode: "g" }],
          steps: ["Kho cá"],
          allergenTags: [],
        },
        {
          title: "Súp cà chua cà rốt",
          description: "Món chay thanh đạm",
          prepMinutes: 20,
          servings: 2,
          ingredients: [
            { name: "Cà chua", quantity: 300, unitCode: "g" },
            { name: "Cà rốt", quantity: 150, unitCode: "g" },
          ],
          steps: ["Nấu mềm cà chua và cà rốt, nêm muối tiêu"],
          allergenTags: [],
        },
      ],
      []
    );

    const safe = processor.filterAllergies(matched, ["hải sản"]);
    expect(safe.length).toBe(1);
    expect(safe[0].title).toBe("Súp cà chua cà rốt");

    expect(
      findAllergyConflicts(
        {
          title: "Canh chua",
          ingredients: ["Cà rốt"],
          steps: ["Nêm chút nước mắm"],
        },
        ["đậu phộng", "hải sản"]
      ).map((c) => c.allergy)
    ).toEqual(["hải sản"]);
    expect(
      findAllergyConflicts(
        {
          title: "Súp cà chua cà rốt",
          ingredients: ["Cà chua", "Cà rốt"],
          steps: ["Chiên sơ và chần sơ cho chín tới, lắc đều tay"],
        },
        ["đậu phộng", "hải sản"]
      )
    ).toEqual([]);
    expect(
      findAllergyConflicts(
        {
          title: "Bún xào của gia đình",
          steps: ["Trụng bún qua nước sôi, ghé bếp nêm muối"],
        },
        ["hải sản", "trứng"]
      )
    ).toEqual([]);
  });

  test("preserves sourceRecipeId and structured requiredQty/requiredUnitCode", () => {
    const matched = processor.matchWithFridge(
      [
        {
          sourceRecipeId: "rec-123",
          title: "Trứng chiên cà chua",
          description: "Nhanh gọn",
          prepMinutes: 15,
          servings: 2,
          ingredients: [{ name: "Cà chua", quantity: 0.3, unitCode: "kg" }],
          steps: ["Chiên trứng với cà chua"],
          allergenTags: [],
        },
      ],
      [
        {
          id: "f1",
          itemName: "Cà chua",
          normalizedName: "ca chua",
          quantity: 500,
          unitCode: "g",
          expiryDate: "2026-12-31",
          daysLeft: 2,
          isExpiringSoon: true,
        },
      ]
    );

    expect(matched[0].sourceRecipeId).toBe("rec-123");
    expect(matched[0].availableIngredients[0].requiredQty).toBe(0.3);
    expect(matched[0].availableIngredients[0].requiredUnitCode).toBe("kg");
  });
});
