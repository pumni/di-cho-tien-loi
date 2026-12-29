"use client";

import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ChefHat,
  Clock,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  NEW_LIST_VALUE,
  TargetListPicker,
  useShoppingListOptions,
} from "@/components/shopping/target-list-picker";
import { Alert } from "@/components/ui/alert";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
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
import { cn, formatDateISO, normalizeText } from "@/lib/utils";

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
  steps: string[];
  allergenTags?: string[];
}

const CUISINE_PRESETS = ["Việt Nam", "Nhật Bản", "Hàn Quốc", "Châu Á", "Eat Clean"];

const DIET_OPTIONS = [
  { value: "balanced", label: "Cân bằng (Mặc định)" },
  { value: "eat-clean", label: "Eat Clean" },
  { value: "vegetarian", label: "Ăn chay" },
  { value: "low-carb", label: "Ít tinh bột (Low-carb)" },
  { value: "high-protein", label: "Giàu đạm" },
];

export default function AiSuggestPage() {
  const router = useRouter();
  const [servings, setServings] = useState("3");
  const [maxPrepMinutes, setMaxPrepMinutes] = useState("40");
  const [cuisinePreference, setCuisinePreference] = useState("Việt Nam");
  const [dietType, setDietType] = useState("balanced");
  const [savedAllergies, setSavedAllergies] = useState<string[]>([]);
  const [appliedAllergies, setAppliedAllergies] = useState<string[]>([]);
  const [includeHouseholdAllergies, setIncludeHouseholdAllergies] = useState(true);
  const [extraAllergies, setExtraAllergies] = useState("");
  const [prioritizeExpiring, setPrioritizeExpiring] = useState(true);

  useEffect(() => {
    fetch("/api/profile/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.data) return;
        if (j.data.defaultServings) setServings(String(j.data.defaultServings));
        if (j.data.favoriteCuisines?.[0]) setCuisinePreference(j.data.favoriteCuisines[0]);
        if (j.data.dietType) setDietType(j.data.dietType);
        if (Array.isArray(j.data.allergies)) setSavedAllergies(j.data.allergies);
      })
      .catch(() => {});
  }, []);

  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<VerifiedSuggestion[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState<VerifiedSuggestion | null>(null);
  const [addingTitle, setAddingTitle] = useState<string | null>(null);
  const [buyTarget, setBuyTarget] = useState<VerifiedSuggestion | null>(null);
  const {
    lists: shoppingLists,
    targetListId,
    setTargetListId,
  } = useShoppingListOptions(buyTarget !== null);

  // Add to Meal Plan dialog
  const [mealTarget, setMealTarget] = useState<VerifiedSuggestion | null>(null);
  const [planDate, setPlanDate] = useState(formatDateISO(new Date()));
  const [planSlot, setPlanSlot] = useState("dinner");
  const [savingMeal, setSavingMeal] = useState(false);

  async function confirmAddToMealPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!mealTarget) return;
    setSavingMeal(true);
    try {
      const planRes = await fetch(`/api/meal-plans?startDate=${planDate}`);
      if (!planRes.ok) {
        toast.error("Không thể tải dữ liệu thực đơn.");
        return;
      }
      const planJson = await planRes.json();

      // 1. Reuse existing recipe if this came from fallback or matches an existing recipe title
      let targetRecipeId = mealTarget.sourceRecipeId ?? null;
      if (!targetRecipeId) {
        const existingRes = await fetch(`/api/recipes?q=${encodeURIComponent(mealTarget.title)}`);
        if (existingRes.ok) {
          const existingJson = await existingRes.json();
          const normTitle = normalizeText(mealTarget.title);
          const found = (
            existingJson.data as Array<{ id: string; title: string }> | undefined
          )?.find((r) => normalizeText(r.title) === normTitle);
          if (found) targetRecipeId = found.id;
        }
      }

      if (!targetRecipeId) {
        const catRes = await fetch("/api/catalog");
        if (!catRes.ok) {
          toast.error("Không thể tải danh mục đơn vị tính.");
          return;
        }
        const catJson = await catRes.json();
        const units = catJson.data.units as Array<{ id: string; code: string }>;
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

        const recipeRes = await fetch("/api/recipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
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
                    displayName: "Nguyên liệu theo gợi ý AI",
                    quantity: 1,
                    unitId: fallbackUnitId,
                  },
                ],
          }),
        });
        if (!recipeRes.ok) {
          const errJson = await recipeRes.json();
          toast.error(errJson?.error?.message ?? "Không thể lưu công thức từ gợi ý AI.");
          return;
        }
        const recipeJson = await recipeRes.json();
        targetRecipeId = recipeJson.data.id;
      }

      const entryRes = await fetch(`/api/meal-plans/${planJson.data.id}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mealDate: planDate,
          mealSlot: planSlot,
          recipeId: targetRecipeId,
          servings: Math.max(1, mealTarget.servings),
        }),
      });
      if (entryRes.ok) {
        toast.success(
          "Đã thêm vào thực đơn!",
          `"${mealTarget.title}" đã được lên lịch ngày ${planDate}.`,
          { label: "Xem thực đơn →", onClick: () => router.push("/meal-plan" as Route) }
        );
        setMealTarget(null);
      } else {
        const errJson = await entryRes.json();
        toast.error(errJson?.error?.message ?? "Không thể thêm món vào thực đơn.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSavingMeal(false);
    }
  }

  async function fetchSuggestions(forceRefresh = false) {
    setLoading(true);
    setHasSearched(true);
    try {
      const res = await fetch("/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          servings: Number(servings),
          maxPrepMinutes: Number(maxPrepMinutes),
          cuisinePreference,
          dietType,
          prioritizeExpiring,
          includeHouseholdAllergies,
          extraAllergies: extraAllergies
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          forceRefresh,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setSource(json.data.source);
        setNotice(json.data.notice);
        setDisclaimer(json.data.disclaimer);
        setAppliedAllergies(json.data.appliedAllergies ?? []);
        setSuggestions(json.data.suggestions ?? []);
        toast.success(
          "Đã có gợi ý món ăn!",
          `Tìm thấy ${(json.data.suggestions ?? []).length} món phù hợp với tủ lạnh nhà bạn.`
        );
      } else {
        toast.error(json?.error?.message ?? "Không thể lấy gợi ý món ăn.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }

  function addMissingToShopping(s: VerifiedSuggestion) {
    if (s.missingIngredients.length === 0) {
      toast.info(`Món "${s.title}" đã đủ nguyên liệu trong tủ lạnh!`);
      return;
    }
    setBuyTarget(s);
  }

  async function confirmAddMissingToShopping() {
    if (!buyTarget) return;
    setAddingTitle(buyTarget.title);
    try {
      const res = await fetch("/api/shopping-lists/add-missing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetListId: targetListId === NEW_LIST_VALUE ? null : targetListId,
          newListTitle: `Nguyên liệu cho món: ${buyTarget.title}`,
          periodType: "daily",
          items: buyTarget.missingIngredients.map((m) => ({
            itemName: m.name,
            quantity: m.quantity,
            unitCode: m.unitCode,
          })),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        const listId = json.data?.list?.id as string | undefined;
        const mergedCount = Number(json.data?.mergedCount ?? 0);
        const addedCount = Number(json.data?.addedCount ?? json.data?.itemsAdded ?? 0);
        toast.success(
          json.data?.createdNew ? "Đã tạo danh sách mua sắm" : "Đã cập nhật danh sách mua sắm",
          mergedCount > 0
            ? `Thêm mới ${addedCount} món, cộng gộp ${mergedCount} món trùng.`
            : `${addedCount} nguyên liệu thiếu cho món "${buyTarget.title}".`,
          listId
            ? {
                label: "Mở danh sách →",
                onClick: () => router.push(`/shopping?listId=${listId}` as Route),
              }
            : undefined
        );
        setBuyTarget(null);
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm vào danh sách mua sắm.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setAddingTitle(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gợi ý món ăn thông minh (AI)"
        description="Kết hợp Gemini AI với hậu xử lý đối chiếu tủ lạnh thực tế, lọc dị ứng cứng và tự động Fallback khi cần."
      />

      {/* Constraints card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Tùy chỉnh ràng buộc bữa ăn</CardTitle>
              <CardDescription>
                {savedAllergies.length > 0
                  ? `Đang áp dụng dị ứng từ Cài đặt: ${savedAllergies.join(", ")}.`
                  : "Dị ứng lưu trong Cài đặt luôn được áp dụng tự động."}
              </CardDescription>
            </div>
            {source && (
              <Badge
                variant={
                  source === "gemini" ? "success" : source === "cache" ? "default" : "warning"
                }
              >
                Nguồn:{" "}
                {source === "gemini"
                  ? "Gemini AI"
                  : source === "cache"
                    ? "Cache"
                    : "Rule-based Fallback"}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="ai-servings">Khẩu phần (người)</Label>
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
              <Label htmlFor="ai-time">Thời gian tối đa (phút)</Label>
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
              <Label htmlFor="ai-cuisine">Khẩu vị ưu tiên</Label>
              <Input
                id="ai-cuisine"
                value={cuisinePreference}
                onChange={(e) => setCuisinePreference(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-diet">Chế độ dinh dưỡng</Label>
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
              <Label htmlFor="ai-allergies">Dị ứng thêm (phẩy để tách)</Label>
              <Input
                id="ai-allergies"
                placeholder="tôm, sữa, đậu phộng..."
                value={extraAllergies}
                onChange={(e) => setExtraAllergies(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Gợi ý nhanh:
            </span>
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
                      ? "border-primary/30 bg-secondary text-secondary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-border-subtle pt-2 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <label
                htmlFor="prioritize-expiring"
                className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground select-none"
              >
                <Checkbox
                  id="prioritize-expiring"
                  checked={prioritizeExpiring}
                  onCheckedChange={(checked) => setPrioritizeExpiring(checked)}
                />
                Ưu tiên tận dụng thực phẩm sắp hết hạn (≤ 3 ngày)
              </label>
              <label
                htmlFor="include-household-allergies"
                className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground select-none"
              >
                <Checkbox
                  id="include-household-allergies"
                  checked={includeHouseholdAllergies}
                  onCheckedChange={(checked) => setIncludeHouseholdAllergies(checked)}
                />
                Lọc dị ứng cả gia đình
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => fetchSuggestions(true)}
              >
                <RefreshCw className={cn("size-4", loading && "animate-spin")} />
                Gợi ý mới (bỏ cache)
              </Button>
              <Button size="sm" disabled={loading} onClick={() => fetchSuggestions(false)}>
                <Sparkles className="size-4" />
                {loading ? "Đang phân tích tủ lạnh..." : "Gợi ý món ăn"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {appliedAllergies.length > 0 && hasSearched && !loading && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>Đang lọc dị ứng cứng:</span>
          {appliedAllergies.map((a) => (
            <Badge key={a} variant="danger" className="px-2 py-0 text-[11px]">
              {a}
            </Badge>
          ))}
        </div>
      )}

      {notice && (
        <Alert variant="warning">
          <AlertTriangle className="size-4 shrink-0" />
          <span>{notice}</span>
        </Alert>
      )}

      {/* States: Loading / Initial Empty / Results */}
      {loading ? (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Sparkles className="size-3.5 animate-pulse text-primary" />
            Đang đối chiếu tủ lạnh thực tế và lọc an toàn dị ứng...
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i}>
                <CardHeader className="space-y-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="size-3/4" />
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <Skeleton className="h-8 w-full rounded-xl" />
                  <Skeleton className="h-9 w-full rounded-xl" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : !hasSearched ? (
        <EmptyState
          icon={Sparkles}
          title="Sẵn sàng lên thực đơn từ tủ lạnh nhà bạn"
          description="Nhấn “Gợi ý món ăn” để AI phân tích tồn kho thực tế, ưu tiên nguyên liệu sắp hết hạn và gợi ý các món phù hợp khẩu vị."
          action={
            <p className="text-xs text-muted-foreground">
              Ưu tiên đồ ≤ 3 ngày · Lọc dị ứng cứng · Đối chiếu kho thực tế
            </p>
          }
        />
      ) : suggestions.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="Chưa tìm thấy món phù hợp"
          description="Thử nới lỏng thời gian chế biến, khẩu vị hoặc bấm Gợi ý mới (bỏ cache)."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {suggestions.map((s) => (
            <Card key={s.title} className="flex flex-col transition-shadow hover:shadow-elevated">
              <CardHeader className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-lg leading-snug">{s.title}</CardTitle>
                  <div className="flex shrink-0 items-center gap-2.5 pt-0.5 text-xs text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" /> {s.prepMinutes}p
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" /> {s.servings}
                    </span>
                  </div>
                </div>
                <CardDescription className="line-clamp-2">{s.description}</CardDescription>

                {s.usesExpiringItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {s.usesExpiringItems.map((name) => (
                      <Badge key={name} variant="warning">
                        Ưu tiên sắp hết hạn: {name}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardHeader>

              <CardContent className="mt-auto space-y-3">
                <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs">
                  <span className="text-muted-foreground tabular-nums">
                    Đang có{" "}
                    <strong className="text-foreground">{s.availableIngredients.length}</strong>{" "}
                    nguyên liệu
                  </span>
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      s.missingIngredients.length === 0 ? "text-success" : "text-warning"
                    )}
                  >
                    {s.missingIngredients.length === 0
                      ? "Đủ đồ trong tủ"
                      : `Thiếu ${s.missingIngredients.length} món`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setActiveSuggestion(s)}
                  >
                    <ChefHat className="size-4" />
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
                    <CalendarPlus className="size-4" />
                    Thực đơn
                  </Button>
                  <Button
                    size="sm"
                    variant={s.missingIngredients.length > 0 ? "secondary" : "ghost"}
                    disabled={addingTitle === s.title || s.missingIngredients.length === 0}
                    onClick={() => addMissingToShopping(s)}
                  >
                    <ShoppingCart className="size-4" />
                    {addingTitle === s.title
                      ? "Đang thêm..."
                      : s.missingIngredients.length > 0
                        ? "Mua đồ thiếu"
                        : "Đã đủ đồ"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {disclaimer && <p className="pt-1 text-center text-xs text-muted-foreground">{disclaimer}</p>}

      {/* Sheet: Full Recipe Suggestion Detail */}
      <Sheet
        open={activeSuggestion !== null}
        onOpenChange={(open) => !open && setActiveSuggestion(null)}
      >
        <SheetContent side="right" className="max-w-lg">
          {activeSuggestion && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <Badge variant="default">
                    <Sparkles className="size-3" /> Gợi ý AI
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <Clock className="size-3.5" /> {activeSuggestion.prepMinutes} phút
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <Users className="size-3.5" /> {activeSuggestion.servings} khẩu phần
                  </span>
                </div>
                <SheetTitle className="text-xl">{activeSuggestion.title}</SheetTitle>
                <SheetDescription>{activeSuggestion.description}</SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                {activeSuggestion.usesExpiringItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeSuggestion.usesExpiringItems.map((name) => (
                      <Badge key={name} variant="warning">
                        Ưu tiên sắp hết hạn: {name}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-success uppercase">
                    Nguyên liệu đang có ({activeSuggestion.availableIngredients.length})
                  </h4>
                  {activeSuggestion.availableIngredients.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Không có</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {activeSuggestion.availableIngredients.map((a) => {
                        const isUnitMismatch = a.availabilityStatus === "unit_mismatch";
                        return (
                          <li
                            key={a.name}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs",
                              isUnitMismatch
                                ? "border-warning/30 bg-warning-subtle/50"
                                : "border-success/20 bg-success-subtle/50"
                            )}
                          >
                            <span className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                              <span>{a.name}</span>
                              {isUnitMismatch && (
                                <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                  Khác đơn vị — cần kiểm tra
                                </Badge>
                              )}
                            </span>
                            <span className="text-muted-foreground tabular-nums">
                              cần {a.required} · có {a.inFridge}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-warning uppercase">
                    Nguyên liệu cần mua thêm ({activeSuggestion.missingIngredients.length})
                  </h4>
                  {activeSuggestion.missingIngredients.length === 0 ? (
                    <Alert variant="success">
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>Tủ lạnh đã đủ toàn bộ nguyên liệu cho món này!</span>
                    </Alert>
                  ) : (
                    <ul className="space-y-1.5">
                      {activeSuggestion.missingIngredients.map((m) => (
                        <li
                          key={m.name}
                          className="flex items-center justify-between gap-2 rounded-xl border border-warning/25 bg-warning-subtle/50 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-foreground">{m.name}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {m.quantity} {m.unitCode}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-foreground uppercase">
                    Các bước chế biến
                  </h4>
                  <ol className="space-y-2.5">
                    {activeSuggestion.steps.map((step, idx) => (
                      <li key={step} className="flex gap-3 text-sm leading-relaxed">
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="text-foreground/90">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    className="w-full"
                    variant="outline"
                    onClick={() => {
                      setPlanDate(formatDateISO(new Date()));
                      setMealTarget(activeSuggestion);
                    }}
                  >
                    <CalendarPlus className="size-4" />
                    Thêm món này vào thực đơn tuần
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
                        : `Thêm ${activeSuggestion.missingIngredients.length} nguyên liệu thiếu vào danh sách mua`}
                    </Button>
                  )}
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Dialog: Thêm món gợi ý AI vào thực đơn */}
      <Dialog open={mealTarget !== null} onOpenChange={(open) => !open && setMealTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm món vào thực đơn tuần</DialogTitle>
            <DialogDescription>
              {mealTarget
                ? mealTarget.sourceRecipeId
                  ? `Thêm "${mealTarget.title}" từ kho công thức sẵn có vào lịch nấu ăn.`
                  : `Lưu "${mealTarget.title}" vào lịch nấu ăn. Nếu món chưa có trong kho, công thức sẽ được giữ ở trạng thái chờ duyệt (chỉ bạn và Admin thấy).`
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
      {/* Dialog: Chọn danh sách mua sắm cho nguyên liệu thiếu từ AI */}
      <Dialog open={buyTarget !== null} onOpenChange={(open) => !open && setBuyTarget(null)}>
        <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm nguyên liệu thiếu vào mua sắm</DialogTitle>
            <DialogDescription>
              {buyTarget
                ? `${buyTarget.missingIngredients.length} nguyên liệu thiếu cho món "${buyTarget.title}".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {buyTarget && (
              <ul className="divide-y divide-border-subtle text-sm">
                {buyTarget.missingIngredients.map((m) => (
                  <li
                    key={`${m.name}-${m.unitCode}`}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <span className="font-medium text-foreground">{m.name}</span>
                    <Badge variant="warning" className="tabular-nums">
                      {m.quantity} {m.unitCode}
                    </Badge>
                  </li>
                ))}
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
