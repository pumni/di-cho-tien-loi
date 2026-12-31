"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  RefreshCw,
  Settings2,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  NEW_LIST_VALUE,
  TargetListPicker,
  useShoppingListOptions,
} from "@/components/shopping/target-list-picker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { catalogQueryOptions, usePreferences } from "@/hooks/queries/use-shared";
import { useAddMissingToShoppingListMutation } from "@/hooks/queries/use-shopping";
import { apiFetch, getApiErrorMessage } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { cn, formatDateISO, normalizeText } from "@/lib/utils";

interface ProviderSummary {
  kind: string;
  model: string;
  displayName: string;
}

interface ExcludedFridgeItem {
  itemName: string;
  allergy: string;
}

interface FilteredSuggestion {
  title: string;
  description: string;
  matchedAllergies: string[];
  matchedTerms: string[];
  reason: string;
}

interface AiContextSummary {
  totalFridgeItems: number;
  safeFridgeItems: number;
  expiringItemNames: string[];
  excludedFridgeItems: ExcludedFridgeItem[];
  appliedAllergies: string[];
  recentMealsCount: number;
  favoritesCount: number;
}

interface AiContextPreviewResponse {
  provider: ProviderSummary | null;
  personalAllergies: string[];
  householdAllergies: string[];
  totalFridgeItems: number;
  expiringItemNames: string[];
  excludedFridgeItems: ExcludedFridgeItem[];
  recentMealsCount: number;
  favoritesCount: number;
}

interface VerifiedSuggestion {
  sourceRecipeId?: string;
  title: string;
  description: string;
  prepMinutes: number;
  servings: number;
  usesExpiringItems: string[];
  availableIngredients: Array<{
    name: string;
    required: string;
    requiredQty?: number;
    requiredUnitCode?: string;
    inFridge: string;
    isExpiringSoon: boolean;
    availabilityStatus?: "enough" | "partial" | "unit_mismatch";
  }>;
  missingIngredients: Array<{
    name: string;
    quantity: number;
    unitCode: string;
  }>;
  matchRatio: number;
  steps: string[];
  allergenTags?: string[];
}

interface AiRecommendationsResponse {
  source: "ai" | "cache" | "fallback_rule_based" | string;
  provider: ProviderSummary | null;
  notice: string | null;
  disclaimer: string | null;
  appliedAllergies?: string[];
  suggestions?: VerifiedSuggestion[];
  filteredSuggestions?: FilteredSuggestion[];
  retriedForAllergy?: boolean;
  contextSummary?: AiContextSummary;
}

const CUISINE_PRESETS = ["Việt Nam", "Nhật Bản", "Hàn Quốc", "Châu Á", "Eat Clean"];

const DIET_OPTIONS = [
  { value: "balanced", label: "Cân bằng" },
  { value: "eat-clean", label: "Eat Clean" },
  { value: "vegetarian", label: "Ăn chay" },
  { value: "low-carb", label: "Low-carb" },
  { value: "high-protein", label: "Giàu đạm" },
];

const SUGGESTION_COUNT_OPTIONS = [
  { value: "1", label: "1 món" },
  { value: "2", label: "2 món" },
  { value: "3", label: "3 món" },
  { value: "4", label: "4 món" },
  { value: "5", label: "5 món" },
  { value: "6", label: "6 món" },
];

function buildUniqueKeys(values: string[]): string[] {
  const counts = new Map<string, number>();
  return values.map((val) => {
    const count = (counts.get(val) ?? 0) + 1;
    counts.set(val, count);
    return count === 1 ? val : `${val}#${count}`;
  });
}

function formatShortSource(source: string | null, provider: ProviderSummary | null): string {
  if (source === "fallback_rule_based") return "Kho công thức";
  if (source === "cache") return provider ? `${provider.displayName} (đã lưu)` : "Đã lưu";
  return provider ? provider.displayName : "AI";
}

function mergeUniqueLabels(lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const raw of list) {
      const cleaned = raw.trim().replace(/\s+/g, " ");
      const key = normalizeText(cleaned);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

export default function AiSuggestPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const preferencesQuery = usePreferences();
  const contextPreviewQuery = useQuery({
    queryKey: queryKeys.aiContext(),
    queryFn: () => apiFetch<AiContextPreviewResponse>("/api/ai/recommendations"),
    staleTime: 60_000,
  });
  const addMissingMutation = useAddMissingToShoppingListMutation();

  const [preferencesInitialized, setPreferencesInitialized] = useState(false);
  const [servings, setServings] = useState("2");
  const [maxPrepMinutes, setMaxPrepMinutes] = useState("45");
  const [maxSuggestions, setMaxSuggestions] = useState("4");
  const [cuisinePreference, setCuisinePreference] = useState("Việt Nam");
  const [dietType, setDietType] = useState("balanced");
  const [includeHouseholdAllergies, setIncludeHouseholdAllergies] = useState(true);
  const [extraAllergies, setExtraAllergies] = useState("");
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [prioritizeExpiring, setPrioritizeExpiring] = useState(true);

  useEffect(() => {
    if (preferencesInitialized || !preferencesQuery.isSuccess) return;
    const prefs = preferencesQuery.data;
    if (prefs) {
      if (prefs.defaultServings) setServings(String(prefs.defaultServings));
      if (prefs.favoriteCuisines?.[0]) setCuisinePreference(prefs.favoriteCuisines[0]);
      if (prefs.dietType) setDietType(prefs.dietType);
    }
    setPreferencesInitialized(true);
  }, [preferencesInitialized, preferencesQuery.isSuccess, preferencesQuery.data]);

  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [providerInfo, setProviderInfo] = useState<ProviderSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<VerifiedSuggestion[]>([]);
  const [filteredSuggestions, setFilteredSuggestions] = useState<FilteredSuggestion[]>([]);
  const [showFiltered, setShowFiltered] = useState(false);
  const [lastContextSummary, setLastContextSummary] = useState<AiContextSummary | null>(null);

  const [activeSuggestion, setActiveSuggestion] = useState<VerifiedSuggestion | null>(null);
  const [buyTarget, setBuyTarget] = useState<VerifiedSuggestion | null>(null);
  const addingTitle = addMissingMutation.isPending ? (buyTarget?.title ?? null) : null;
  const {
    lists: shoppingLists,
    targetListId,
    setTargetListId,
  } = useShoppingListOptions(buyTarget !== null);

  const [mealTarget, setMealTarget] = useState<VerifiedSuggestion | null>(null);
  const [planDate, setPlanDate] = useState(formatDateISO(new Date()));
  const [planSlot, setPlanSlot] = useState("dinner");
  const [savingMeal, setSavingMeal] = useState(false);

  const preview = contextPreviewQuery.data;
  const parsedExtraAllergies = useMemo(
    () =>
      extraAllergies
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [extraAllergies]
  );

  const upcomingAllergies = useMemo(
    () =>
      mergeUniqueLabels([
        preview?.personalAllergies ?? preferencesQuery.data?.allergies ?? [],
        includeHouseholdAllergies ? (preview?.householdAllergies ?? []) : [],
        parsedExtraAllergies,
      ]),
    [
      preview?.personalAllergies,
      preview?.householdAllergies,
      preferencesQuery.data?.allergies,
      includeHouseholdAllergies,
      parsedExtraAllergies,
    ]
  );

  async function confirmAddToMealPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!mealTarget) return;
    setSavingMeal(true);
    try {
      const plan = await apiFetch<{ id: string }>(`/api/meal-plans?startDate=${planDate}`);

      let targetRecipeId = mealTarget.sourceRecipeId ?? null;
      if (!targetRecipeId) {
        const existing = await apiFetch<Array<{ id: string; title: string }>>(
          `/api/recipes?q=${encodeURIComponent(mealTarget.title)}`
        );
        const normTitle = normalizeText(mealTarget.title);
        const found = existing.find((r) => normalizeText(r.title) === normTitle);
        if (found) targetRecipeId = found.id;
      }

      if (!targetRecipeId) {
        const catalog = await queryClient.fetchQuery(catalogQueryOptions);
        const units = catalog.units;
        const fallbackUnitId = units[0]?.id;
        if (!fallbackUnitId) {
          toast.error("Chưa có đơn vị tính chuẩn trong hệ thống.");
          return;
        }

        const rawIngredients = [
          ...mealTarget.availableIngredients.map((a) => {
            const parts = a.required.trim().split(/\s+/);
            const qty = a.requiredQty ?? (Number(parts[0]) || 1);
            const code = a.requiredUnitCode ?? parts[1] ?? "";
            return {
              displayName: a.name,
              quantity: qty > 0 ? qty : 1,
              unitId: units.find((u) => u.code === code)?.id ?? fallbackUnitId,
            };
          }),
          ...mealTarget.missingIngredients
            .filter((m) => !mealTarget.availableIngredients.some((a) => a.name === m.name))
            .map((m) => ({
              displayName: m.name,
              quantity: m.quantity > 0 ? m.quantity : 1,
              unitId: units.find((u) => u.code === m.unitCode)?.id ?? fallbackUnitId,
            })),
        ];

        const created = await apiFetch<{ id: string }>("/api/recipes", {
          method: "POST",
          json: {
            title: mealTarget.title,
            description: mealTarget.description,
            instructions: mealTarget.steps.join("\n"),
            prepMinutes: Math.max(5, mealTarget.prepMinutes),
            servings: Math.max(1, mealTarget.servings),
            cuisineTags: [cuisinePreference || "Việt Nam"],
            allergenTags: mealTarget.allergenTags ?? [],
            ingredients: rawIngredients.length
              ? rawIngredients
              : [
                  {
                    displayName: "Nguyên liệu theo gợi ý",
                    quantity: 1,
                    unitId: fallbackUnitId,
                  },
                ],
          },
        });
        targetRecipeId = created.id;
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all() }),
          queryClient.invalidateQueries({ queryKey: queryKeys.admin.all() }),
        ]);
      }

      await apiFetch(`/api/meal-plans/${plan.id}/entries`, {
        method: "POST",
        json: {
          mealDate: planDate,
          mealSlot: planSlot,
          recipeId: targetRecipeId,
          servings: Math.max(1, mealTarget.servings),
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.aiContext() }),
      ]);
      toast.success("Đã thêm vào thực đơn", `"${mealTarget.title}" · ngày ${planDate}.`, {
        label: "Xem thực đơn →",
        onClick: () => router.push("/meal-plan" as Route),
      });
      setMealTarget(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể thêm món vào thực đơn."));
    } finally {
      setSavingMeal(false);
    }
  }

  async function fetchSuggestions(forceRefresh = false) {
    setLoading(true);
    setHasSearched(true);
    setShowFiltered(false);
    try {
      const data = await apiFetch<AiRecommendationsResponse>("/api/ai/recommendations", {
        method: "POST",
        json: {
          servings: Number(servings),
          maxPrepMinutes: Number(maxPrepMinutes),
          maxSuggestions: Number(maxSuggestions),
          cuisinePreference,
          dietType,
          prioritizeExpiring,
          includeHouseholdAllergies,
          extraAllergies: parsedExtraAllergies,
          forceRefresh,
        },
      });

      const nextSuggestions = data.suggestions ?? [];
      const nextFiltered = data.filteredSuggestions ?? [];
      setSource(data.source);
      setProviderInfo(data.provider ?? null);
      setNotice(data.notice);
      setDisclaimer(data.disclaimer);
      setSuggestions(nextSuggestions);
      setFilteredSuggestions(nextFiltered);
      setLastContextSummary(data.contextSummary ?? null);

      if (nextSuggestions.length === 0) {
        toast.warning("Chưa tìm thấy món phù hợp", "Thử nới lỏng thời gian nấu hoặc khẩu vị.");
      } else if (data.source === "fallback_rule_based") {
        toast.warning(
          "Đang dùng kho công thức sẵn có",
          `Tìm thấy ${nextSuggestions.length} món phù hợp.`
        );
      } else if (nextFiltered.length > 0) {
        toast.info(
          `${nextSuggestions.length} gợi ý phù hợp`,
          `Đã ẩn ${nextFiltered.length} món do dị ứng.`
        );
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể lấy gợi ý món ăn."));
    } finally {
      setLoading(false);
    }
  }

  function addMissingToShopping(s: VerifiedSuggestion) {
    if (s.missingIngredients.length === 0) return;
    setBuyTarget(s);
  }

  async function confirmAddMissingToShopping() {
    if (!buyTarget) return;
    const target = buyTarget;
    try {
      const result = await addMissingMutation.mutateAsync({
        targetListId: targetListId === NEW_LIST_VALUE ? null : targetListId,
        newListTitle: `Nguyên liệu: ${target.title}`,
        periodType: "daily",
        items: target.missingIngredients.map((m) => ({
          itemName: m.name,
          quantity: m.quantity,
          unitCode: m.unitCode,
        })),
      });
      const listId = result.list?.id;
      const mergedCount = Number(result.mergedCount ?? 0);
      const addedCount = Number(result.addedCount ?? result.itemsAdded ?? 0);
      toast.success(
        result.createdNew ? "Đã tạo danh sách mua sắm" : "Đã cập nhật danh sách",
        mergedCount > 0
          ? `Thêm ${addedCount} món, cộng gộp ${mergedCount} món trùng.`
          : `${addedCount} nguyên liệu cho "${target.title}".`,
        listId
          ? {
              label: "Mở danh sách →",
              onClick: () => router.push(`/shopping?listId=${listId}` as Route),
            }
          : undefined
      );
      setBuyTarget(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể thêm vào danh sách mua sắm."));
    }
  }

  const activeExcludedItems =
    lastContextSummary?.excludedFridgeItems ??
    (includeHouseholdAllergies ? (preview?.excludedFridgeItems ?? []) : []);

  const emptySubtext = useMemo(() => {
    if (!preview) return "Lên thực đơn nhanh từ những gì đang có sẵn trong tủ lạnh.";
    if (preview.totalFridgeItems === 0) {
      return "Tủ lạnh hiện đang trống. Bạn vẫn có thể nhờ gợi ý món đơn giản.";
    }
    if (preview.expiringItemNames.length > 0) {
      return `Từ ${preview.totalFridgeItems} món còn hạn (${preview.expiringItemNames.length} món sắp hết hạn cần dùng trước).`;
    }
    return `Từ ${preview.totalFridgeItems} món còn hạn trong tủ lạnh nhà bạn.`;
  }, [preview]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Hôm nay nấu gì?"
        description="Gợi ý món ăn dựa trên thực phẩm còn hạn trong tủ lạnh nhà bạn."
        action={
          <Link
            href={"/settings" as Route}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            title={preview?.provider ? `Model: ${preview.provider.model}` : "Cài đặt AI & dị ứng"}
          >
            <Settings2 className="size-3.5" />
            <span>
              {contextPreviewQuery.isPending
                ? "Cài đặt"
                : (preview?.provider?.displayName ?? "Cài đặt AI")}
            </span>
          </Link>
        }
      />

      {/* Compact Control Surface */}
      <Card>
        <CardContent className="space-y-4 pt-5">
          {preferencesQuery.isPending ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-9 w-full rounded-lg" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label htmlFor="ai-servings">Khẩu phần</Label>
                <Input
                  id="ai-servings"
                  type="number"
                  min={1}
                  max={20}
                  value={servings}
                  onChange={(e) => setServings(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ai-time">Tối đa (phút)</Label>
                <Input
                  id="ai-time"
                  type="number"
                  min={10}
                  max={180}
                  value={maxPrepMinutes}
                  onChange={(e) => setMaxPrepMinutes(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ai-cuisine">Khẩu vị</Label>
                <Input
                  id="ai-cuisine"
                  value={cuisinePreference}
                  onChange={(e) => setCuisinePreference(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ai-diet">Chế độ ăn</Label>
                <Select
                  value={dietType}
                  items={[
                    ...(!DIET_OPTIONS.some((o) => o.value === dietType)
                      ? [{ value: dietType, label: dietType }]
                      : []),
                    ...DIET_OPTIONS,
                  ]}
                  onValueChange={(val) => {
                    if (val) setDietType(val);
                  }}
                >
                  <SelectTrigger id="ai-diet">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {!DIET_OPTIONS.some((o) => o.value === dietType) && (
                      <SelectItem value={dietType}>{dietType}</SelectItem>
                    )}
                    {DIET_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ai-count">Số món</Label>
                <Select
                  value={maxSuggestions}
                  items={SUGGESTION_COUNT_OPTIONS}
                  onValueChange={(val) => {
                    if (val) setMaxSuggestions(val);
                  }}
                >
                  <SelectTrigger id="ai-count">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUGGESTION_COUNT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Cuisine quick picks + progressive options */}
          {showMoreOptions && (
            <div className="grid grid-cols-1 gap-3 border-t border-border-subtle pt-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ai-allergies">Loại trừ thêm hôm nay (tách bằng dấu phẩy)</Label>
                <Input
                  id="ai-allergies"
                  placeholder="vd: hành tây, ớt, sữa..."
                  value={extraAllergies}
                  onChange={(e) => setExtraAllergies(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Chọn nhanh khẩu vị</Label>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {CUISINE_PRESETS.map((preset) => {
                    const active = cuisinePreference === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCuisinePreference(preset)}
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-primary/35 bg-secondary text-secondary-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-2">
                <label
                  htmlFor="prioritize-expiring"
                  className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground select-none"
                >
                  <Checkbox
                    id="prioritize-expiring"
                    checked={prioritizeExpiring}
                    onCheckedChange={(checked) => setPrioritizeExpiring(checked)}
                  />
                  Ưu tiên đồ sắp hết hạn (≤ 3 ngày)
                </label>
                <label
                  htmlFor="include-household-allergies"
                  className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground select-none"
                >
                  <Checkbox
                    id="include-household-allergies"
                    checked={includeHouseholdAllergies}
                    onCheckedChange={(checked) => setIncludeHouseholdAllergies(checked)}
                  />
                  Áp dụng dị ứng cả gia đình
                </label>
              </div>
            </div>
          )}

          {/* Action footer */}
          <div className="flex flex-col gap-3 border-t border-border-subtle pt-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {upcomingAllergies.length > 0 ? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span>Tránh:</span>
                  {upcomingAllergies.map((a) => (
                    <span
                      key={normalizeText(a)}
                      className="rounded-md bg-destructive-subtle px-1.5 py-0.5 font-medium text-destructive"
                    >
                      {a}
                    </span>
                  ))}
                  {activeExcludedItems.length > 0 && (
                    <span className="text-muted-foreground/85">
                      · bỏ qua {activeExcludedItems.map((i) => i.itemName).join(", ")}
                    </span>
                  )}
                </span>
              ) : (
                <span>Chưa thiết lập dị ứng</span>
              )}
              <button
                type="button"
                onClick={() => setShowMoreOptions((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-foreground/80 transition-colors hover:text-primary"
              >
                <SlidersHorizontal className="size-3" />
                {showMoreOptions ? "Thu gọn" : "Tùy chọn khác"}
              </button>
            </div>

            <div className="flex items-center gap-2 sm:shrink-0">
              {hasSearched && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loading}
                  onClick={() => fetchSuggestions(true)}
                  title="Tạo lại gợi ý khác"
                >
                  <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
                  Làm mới
                </Button>
              )}
              <Button size="sm" disabled={loading} onClick={() => fetchSuggestions(false)}>
                <Sparkles className="size-3.5" />
                {loading ? "Đang tìm món..." : "Gợi ý món ăn"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notice only when fallback or allergy filtering happened */}
      {notice && !loading && (
        <Alert
          variant={source === "fallback_rule_based" ? "warning" : "info"}
          className="flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            {source === "fallback_rule_based" ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 size-4 shrink-0" />
            )}
            <AlertDescription className="text-xs leading-relaxed text-foreground/90">
              {notice}
            </AlertDescription>
          </div>
          {source === "fallback_rule_based" && (
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => fetchSuggestions(true)}
              className="shrink-0"
            >
              <RefreshCw className="size-3.5" />
              Thử lại
            </Button>
          )}
        </Alert>
      )}

      {/* Results area */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {SUGGESTION_COUNT_OPTIONS.slice(0, Number(maxSuggestions) || 4).map((opt) => (
            <Card key={opt.value}>
              <CardHeader className="space-y-2.5">
                <div className="flex items-center justify-between gap-4">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-1.5 w-full rounded-full" />
                <div className="flex gap-2">
                  <Skeleton className="h-8 flex-1 rounded-lg" />
                  <Skeleton className="h-8 w-20 rounded-lg" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : !hasSearched ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
          <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-secondary text-primary">
            <UtensilsCrossed className="size-5" />
          </div>
          <h2 className="font-heading text-base font-semibold text-foreground">
            Chưa có gợi ý nào
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{emptySubtext}</p>
          <Button size="sm" className="mt-4" onClick={() => fetchSuggestions(false)}>
            Gợi ý ngay
          </Button>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
          <ChefHat className="mb-3 size-6 text-muted-foreground" />
          <h2 className="font-heading text-base font-semibold text-foreground">
            Không tìm thấy món phù hợp
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Thử tăng thời gian nấu hoặc đổi khẩu vị rồi bấm Làm mới.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Quiet result meta bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-muted-foreground">
            <span className="tabular-nums">
              <strong className="font-semibold text-foreground">{suggestions.length} món</strong>
              {" · "}
              <span
                title={providerInfo?.model}
                className={source === "ai" ? "font-medium text-ai" : undefined}
              >
                {formatShortSource(source, providerInfo)}
              </span>
            </span>

            {filteredSuggestions.length > 0 && (
              <button
                type="button"
                onClick={() => setShowFiltered((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
                aria-expanded={showFiltered}
              >
                <span>Đã ẩn {filteredSuggestions.length} món vì dị ứng</span>
                {showFiltered ? (
                  <ChevronUp className="size-3.5" />
                ) : (
                  <ChevronDown className="size-3.5" />
                )}
              </button>
            )}
          </div>

          {/* Option C: Quiet read-only disclosure when filtered items exist */}
          {showFiltered && filteredSuggestions.length > 0 && (
            <div className="space-y-2 rounded-xl border border-border-subtle bg-surface-sunken/60 p-3">
              <p className="text-xs text-muted-foreground">
                Chỉ hiển thị để đối chiếu lý do bị chặn — không thể thêm trực tiếp vào thực đơn.
              </p>
              <ul className="space-y-1.5">
                {(() => {
                  const filteredKeys = buildUniqueKeys(
                    filteredSuggestions.map((item) => normalizeText(item.title))
                  );
                  return filteredSuggestions.map((item, idx) => (
                    <li
                      key={filteredKeys[idx]}
                      className="flex flex-col gap-1 rounded-lg border border-border-subtle bg-card px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="font-medium text-foreground">{item.title}</span>
                      <span className="text-warning">{item.reason}</span>
                    </li>
                  ));
                })()}
              </ul>
            </div>
          )}

          {/* Recipe Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(() => {
              const cardKeys = buildUniqueKeys(
                suggestions.map((s) => `${s.sourceRecipeId ?? "ai"}-${normalizeText(s.title)}`)
              );
              return suggestions.map((s, idx) => {
                const matchPct = Math.round((s.matchRatio ?? 0) * 100);
                const totalCount = s.availableIngredients.length + s.missingIngredients.length;
                const missingPreview = s.missingIngredients.slice(0, 2);
                const extraMissingCount = Math.max(
                  0,
                  s.missingIngredients.length - missingPreview.length
                );

                return (
                  <Card
                    key={cardKeys[idx]}
                    className="flex flex-col transition-shadow hover:shadow-elevated"
                  >
                    <CardHeader className="space-y-1.5 pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <CardTitle className="text-base leading-snug">{s.title}</CardTitle>
                        <div className="flex shrink-0 items-center gap-2 pt-0.5 text-xs text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" /> {s.prepMinutes}p
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3" /> {s.servings}
                          </span>
                        </div>
                      </div>
                      <CardDescription className="line-clamp-2 min-h-[2.5em] text-[13px]">
                        {s.description}
                      </CardDescription>
                      {s.usesExpiringItems.length > 0 && (
                        <div className="pt-1">
                          <Badge variant="warning" className="font-normal">
                            Tận dụng: {s.usesExpiringItems.join(", ")}
                          </Badge>
                        </div>
                      )}
                    </CardHeader>

                    <CardContent className="mt-auto space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                          <span className="truncate text-muted-foreground">
                            {s.missingIngredients.length === 0 ? (
                              <span className="font-medium text-success">
                                Đủ nguyên liệu trong tủ
                              </span>
                            ) : (
                              <>
                                Có {s.availableIngredients.length}/{totalCount} · Thiếu{" "}
                                <span className="text-foreground">
                                  {missingPreview.map((m) => m.name).join(", ")}
                                  {extraMissingCount > 0 ? ` +${extraMissingCount}` : ""}
                                </span>
                              </>
                            )}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 font-semibold",
                              matchPct >= 75 ? "text-success" : "text-muted-foreground"
                            )}
                          >
                            {matchPct}%
                          </span>
                        </div>
                        <Progress
                          value={matchPct}
                          size="sm"
                          variant={matchPct >= 75 ? "success" : matchPct >= 40 ? "warm" : "default"}
                          aria-label={`Độ khớp tủ lạnh của ${s.title}`}
                        />
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="flex-1"
                          onClick={() => setActiveSuggestion(s)}
                        >
                          Xem cách làm
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPlanDate(formatDateISO(new Date()));
                            setMealTarget(s);
                          }}
                        >
                          <CalendarPlus className="size-3.5" />
                          Lên lịch
                        </Button>
                        {s.missingIngredients.length > 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={addingTitle === s.title}
                            onClick={() => addMissingToShopping(s)}
                            aria-label={`Mua đồ thiếu cho ${s.title}`}
                            title="Thêm đồ thiếu vào danh sách mua"
                          >
                            <ShoppingCart className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              });
            })()}
          </div>
        </div>
      )}

      {disclaimer && hasSearched && !loading && (
        <p className="text-center text-[11px] text-muted-foreground/80">{disclaimer}</p>
      )}

      {/* Sheet: Recipe detail */}
      <Sheet
        open={activeSuggestion !== null}
        onOpenChange={(open) => !open && setActiveSuggestion(null)}
      >
        <SheetContent side="right" className="max-w-lg">
          {activeSuggestion && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1 text-xs text-muted-foreground tabular-nums">
                  <Badge variant={source === "fallback_rule_based" ? "warning" : "ai"}>
                    {formatShortSource(source, providerInfo)}
                  </Badge>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" /> {activeSuggestion.prepMinutes} phút
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" /> {activeSuggestion.servings} khẩu phần
                  </span>
                </div>
                <SheetTitle className="text-xl">{activeSuggestion.title}</SheetTitle>
                <SheetDescription>{activeSuggestion.description}</SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                {activeSuggestion.usesExpiringItems.length > 0 && (
                  <Badge variant="warning" className="font-normal">
                    Tận dụng đồ sắp hết hạn: {activeSuggestion.usesExpiringItems.join(", ")}
                  </Badge>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-success uppercase">
                    Đang có ({activeSuggestion.availableIngredients.length})
                  </h4>
                  {activeSuggestion.availableIngredients.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Không có</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {(() => {
                        const availKeys = buildUniqueKeys(
                          activeSuggestion.availableIngredients.map(
                            (a) => `${normalizeText(a.name)}-${a.requiredUnitCode ?? ""}`
                          )
                        );
                        return activeSuggestion.availableIngredients.map((a, idx) => {
                          const isUnitMismatch = a.availabilityStatus === "unit_mismatch";
                          const isPartial = a.availabilityStatus === "partial";
                          return (
                            <li
                              key={availKeys[idx]}
                              className={cn(
                                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
                                isUnitMismatch || isPartial
                                  ? "border-warning/30 bg-warning-subtle/50"
                                  : "border-success/20 bg-success-subtle/50"
                              )}
                            >
                              <span className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                                <span>{a.name}</span>
                                {isUnitMismatch && (
                                  <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                    Khác đơn vị
                                  </Badge>
                                )}
                                {isPartial && (
                                  <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                    Thiếu một phần
                                  </Badge>
                                )}
                              </span>
                              <span className="text-muted-foreground tabular-nums">
                                cần {a.required} · có {a.inFridge}
                              </span>
                            </li>
                          );
                        });
                      })()}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-warning uppercase">
                    Cần mua thêm ({activeSuggestion.missingIngredients.length})
                  </h4>
                  {activeSuggestion.missingIngredients.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-lg border border-success/20 bg-success-subtle/50 px-3 py-2 text-xs text-success">
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>Tủ lạnh đã đủ nguyên liệu cho món này.</span>
                    </div>
                  ) : (
                    <ul className="space-y-1.5">
                      {(() => {
                        const missingKeys = buildUniqueKeys(
                          activeSuggestion.missingIngredients.map(
                            (m) => `${normalizeText(m.name)}-${m.unitCode}`
                          )
                        );
                        return activeSuggestion.missingIngredients.map((m, idx) => (
                          <li
                            key={missingKeys[idx]}
                            className="flex items-center justify-between gap-2 rounded-lg border border-warning/25 bg-warning-subtle/50 px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-foreground">{m.name}</span>
                            <span className="text-muted-foreground tabular-nums">
                              {m.quantity} {m.unitCode}
                            </span>
                          </li>
                        ));
                      })()}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-foreground uppercase">
                    Cách làm
                  </h4>
                  <ol className="space-y-2.5">
                    {(() => {
                      const stepKeys = buildUniqueKeys(activeSuggestion.steps);
                      return activeSuggestion.steps.map((step, idx) => (
                        <li key={stepKeys[idx]} className="flex gap-3 text-sm leading-relaxed">
                          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="text-foreground/90">{step}</span>
                        </li>
                      ));
                    })()}
                  </ol>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    className="w-full"
                    variant="outline"
                    onClick={() => {
                      setPlanDate(formatDateISO(new Date()));
                      setMealTarget(activeSuggestion);
                    }}
                  >
                    <CalendarPlus className="size-4" />
                    Thêm vào thực đơn tuần
                  </Button>
                  {activeSuggestion.missingIngredients.length > 0 && (
                    <Button
                      className="w-full"
                      disabled={addingTitle === activeSuggestion.title}
                      onClick={() => addMissingToShopping(activeSuggestion)}
                    >
                      <ShoppingCart className="size-4" />
                      {addingTitle === activeSuggestion.title
                        ? "Đang thêm..."
                        : `Mua ${activeSuggestion.missingIngredients.length} nguyên liệu thiếu`}
                    </Button>
                  )}
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Dialog: Add to meal plan */}
      <Dialog open={mealTarget !== null} onOpenChange={(open) => !open && setMealTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm vào thực đơn tuần</DialogTitle>
            <DialogDescription>
              {mealTarget
                ? mealTarget.sourceRecipeId
                  ? `Thêm "${mealTarget.title}" vào lịch nấu ăn.`
                  : `Lưu "${mealTarget.title}" vào lịch nấu ăn (giữ ở trạng thái chờ duyệt cho riêng bạn và Admin).`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={confirmAddToMealPlan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ai-plan-date">Ngày</Label>
                  <Input
                    id="ai-plan-date"
                    type="date"
                    value={planDate}
                    onChange={(e) => setPlanDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-plan-slot">Buổi ăn</Label>
                  <Select
                    value={planSlot}
                    items={{
                      breakfast: "Bữa sáng",
                      lunch: "Bữa trưa",
                      dinner: "Bữa tối",
                      snack: "Bữa phụ",
                    }}
                    onValueChange={(val) => {
                      if (val) setPlanSlot(val);
                    }}
                  >
                    <SelectTrigger id="ai-plan-slot">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="breakfast">Bữa sáng</SelectItem>
                      <SelectItem value="lunch">Bữa trưa</SelectItem>
                      <SelectItem value="dinner">Bữa tối</SelectItem>
                      <SelectItem value="snack">Bữa phụ</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setMealTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingMeal}>
                  {savingMeal ? "Đang lưu..." : "Xác nhận thêm"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add missing ingredients to shopping list */}
      <Dialog open={buyTarget !== null} onOpenChange={(open) => !open && setBuyTarget(null)}>
        <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm đồ thiếu vào mua sắm</DialogTitle>
            <DialogDescription>
              {buyTarget
                ? `${buyTarget.missingIngredients.length} nguyên liệu cho "${buyTarget.title}".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {buyTarget && (
              <ul className="divide-y divide-border-subtle text-sm">
                {(() => {
                  const buyKeys = buildUniqueKeys(
                    buyTarget.missingIngredients.map(
                      (m) => `${normalizeText(m.name)}-${m.unitCode}`
                    )
                  );
                  return buyTarget.missingIngredients.map((m, idx) => (
                    <li key={buyKeys[idx]} className="flex items-center justify-between gap-2 py-2">
                      <span className="font-medium text-foreground">{m.name}</span>
                      <Badge variant="warning" className="tabular-nums">
                        {m.quantity} {m.unitCode}
                      </Badge>
                    </li>
                  ));
                })()}
              </ul>
            )}
            <TargetListPicker
              id="ai-missing-target-list"
              lists={shoppingLists}
              value={targetListId}
              onChange={setTargetListId}
            />
          </DialogBody>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="outline" onClick={() => setBuyTarget(null)}>
              Hủy
            </Button>
            <Button
              disabled={addingTitle !== null || !buyTarget}
              onClick={confirmAddMissingToShopping}
            >
              {addingTitle !== null
                ? "Đang thêm..."
                : targetListId === NEW_LIST_VALUE
                  ? "Tạo danh sách mới"
                  : "Thêm vào danh sách đã chọn"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
