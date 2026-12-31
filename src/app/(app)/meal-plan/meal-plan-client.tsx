"use client";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  ShoppingCart,
  Sparkles,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  MealDailyGrid,
  MealListView,
  MealWeeklyMatrix,
} from "@/components/meal-plan/meal-calendar-grid";
import {
  CookPreviewDialog,
  MealEntryFormDialog,
  MissingIngredientsDialog,
  SuggestMealsDialog,
} from "@/components/meal-plan/meal-dialogs";
import {
  getMealDateRange,
  type MealEntry,
  type MissingItem,
  type RecipeOption,
} from "@/components/meal-plan/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import {
  useAddMealEntryMutation,
  useCookMealEntryMutation,
  useDeleteMealEntryMutation,
  useGenerateShoppingListFromMissingMutation,
  useMealCookPreviewQuery,
  useMealPlanRangeQuery,
  useMissingIngredientsQuery,
  useUpdateMealEntryMutation,
} from "@/hooks/queries/use-meal-plan";
import { useRecipesQuery } from "@/hooks/queries/use-recipes";
import { getApiErrorMessage } from "@/lib/api-client";
import { addDaysISO, formatDateISO, formatDateVN } from "@/lib/utils";

const EMPTY_RECIPES: RecipeOption[] = [];
const EMPTY_MISSING: MissingItem[] = [];

export default function MealPlanPage({ initialTodayISO }: { initialTodayISO?: string }) {
  const router = useRouter();
  const todayISO = initialTodayISO ?? formatDateISO(new Date());
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [periodMode, setPeriodMode] = useState<"weekly" | "daily">("weekly");
  const [selectedDay, setSelectedDay] = useState(todayISO);
  const [weekStart, setWeekStart] = useState(todayISO);
  const weekEnd = addDaysISO(weekStart, 6);

  // Add entry dialog
  const [addOpen, setAddOpen] = useState(false);
  const [mealDate, setMealDate] = useState(todayISO);
  const [mealSlot, setMealSlot] = useState("dinner");
  const [recipeId, setRecipeId] = useState("");
  const [servings, setServings] = useState("3");

  // Edit entry dialog
  const [editTarget, setEditTarget] = useState<MealEntry | null>(null);
  const [editDate, setEditDate] = useState(todayISO);
  const [editSlot, setEditSlot] = useState("dinner");
  const [editRecipeId, setEditRecipeId] = useState("");
  const [editServings, setEditServings] = useState("3");

  // Suggest, Missing, Cook dialogs
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [cookOpen, setCookOpen] = useState(false);
  const [cookEntryId, setCookEntryId] = useState<string | null>(null);

  const planQuery = useMealPlanRangeQuery(weekStart, weekEnd);
  const plan = planQuery.data ?? null;
  const loading = planQuery.isPending;

  const recipesQuery = useRecipesQuery({});
  const recipes: RecipeOption[] = recipesQuery.data ?? EMPTY_RECIPES;

  const addEntryMutation = useAddMealEntryMutation();
  const updateEntryMutation = useUpdateMealEntryMutation();
  const deleteEntryMutation = useDeleteMealEntryMutation();
  const cookEntryMutation = useCookMealEntryMutation();
  const generateShoppingMutation = useGenerateShoppingListFromMissingMutation();

  const missingStart = periodMode === "daily" ? selectedDay : (plan?.startDate ?? null);
  const missingEnd = periodMode === "daily" ? selectedDay : (plan?.endDate ?? null);
  const missingQuery = useMissingIngredientsQuery(
    plan?.id ?? null,
    missingStart,
    missingEnd,
    previewOpen
  );
  const missingItems = missingQuery.data ?? EMPTY_MISSING;
  const loadingMissing = previewOpen && (missingQuery.isPending || missingQuery.isFetching);

  const cookQuery = useMealCookPreviewQuery(cookEntryId, cookOpen);
  const cookPreview = cookQuery.data ?? null;
  const loadingCook = cookOpen && (cookQuery.isPending || cookQuery.isFetching);

  useEffect(() => {
    if (recipes.length > 0) {
      setRecipeId((prev) => prev || recipes[0].id);
    }
  }, [recipes]);

  useEffect(() => {
    if (selectedDay < weekStart || selectedDay > weekEnd) {
      setSelectedDay(weekStart);
    }
  }, [weekStart, weekEnd, selectedDay]);

  useEffect(() => {
    if (!previewOpen || !missingQuery.isError) return;
    toast.error(
      getApiErrorMessage(missingQuery.error, "Không thể kiểm tra nguyên liệu còn thiếu.")
    );
  }, [previewOpen, missingQuery.isError, missingQuery.error]);

  useEffect(() => {
    if (!cookOpen || !cookQuery.isError) return;
    toast.error(getApiErrorMessage(cookQuery.error, "Không thể tải thông tin nguyên liệu sẽ trừ."));
    setCookOpen(false);
    setCookEntryId(null);
  }, [cookOpen, cookQuery.isError, cookQuery.error]);

  const weekDates = useMemo(
    () =>
      plan ? getMealDateRange(plan.startDate, plan.endDate) : getMealDateRange(weekStart, weekEnd),
    [plan, weekStart, weekEnd]
  );

  const visibleEntries = useMemo(() => {
    const all = plan?.entries ?? [];
    return periodMode === "daily" ? all.filter((e) => e.mealDate === selectedDay) : all;
  }, [plan, periodMode, selectedDay]);

  const fridgeSuggestedRecipes = useMemo(
    () =>
      [...recipes].sort((a, b) => b.matchRatio - a.matchRatio || b.matchedCount - a.matchedCount),
    [recipes]
  );

  const entriesByCell = useMemo(() => {
    const map = new Map<string, MealEntry[]>();
    for (const entry of plan?.entries ?? []) {
      const key = `${entry.mealDate}__${entry.mealSlot}`;
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    return map;
  }, [plan]);

  const totalEntries = visibleEntries.length;
  const cookedEntries = visibleEntries.filter((e) => e.isCooked).length;
  const cookedPct = totalEntries > 0 ? Math.round((cookedEntries / totalEntries) * 100) : 0;

  function openAddDialog(presetDate?: string, presetSlot?: string, presetRecipeId?: string) {
    setMealDate(presetDate ?? (periodMode === "daily" ? selectedDay : todayISO));
    setMealSlot(presetSlot ?? "dinner");
    if (presetRecipeId) setRecipeId(presetRecipeId);
    setAddOpen(true);
  }

  function openEditDialog(entry: MealEntry) {
    setEditTarget(entry);
    setEditDate(entry.mealDate);
    setEditSlot(entry.mealSlot);
    setEditRecipeId(entry.recipeId);
    setEditServings(String(entry.servings));
  }

  async function saveEditEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget || !editRecipeId) return;
    try {
      await updateEntryMutation.mutateAsync({
        entryId: editTarget.id,
        mealDate: editDate,
        mealSlot: editSlot,
        recipeId: editRecipeId,
        servings: Math.max(1, Number(editServings) || 2),
      });
      toast.success("Đã cập nhật bữa ăn trong thực đơn.");
      setEditTarget(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể cập nhật bữa ăn."));
    }
  }

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!plan || !recipeId) return;
    try {
      await addEntryMutation.mutateAsync({
        planId: plan.id,
        mealDate,
        mealSlot,
        recipeId,
        servings: Math.max(1, Number(servings) || 3),
      });
      toast.success("Đã thêm món vào thực đơn.");
      setAddOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể thêm món vào thực đơn."));
    }
  }

  async function deleteEntry(entryId: string) {
    try {
      await deleteEntryMutation.mutateAsync(entryId);
      toast.success("Đã xóa món khỏi thực đơn.");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể xóa món khỏi thực đơn."));
    }
  }

  function openCookPreview(entryId: string) {
    setCookEntryId(entryId);
    setCookOpen(true);
  }

  async function confirmCook() {
    if (!cookPreview) return;
    try {
      const result = await cookEntryMutation.mutateAsync(cookPreview.entryId);
      toast.success(
        "Đã hoàn thành bữa ăn!",
        `Hệ thống tự động trừ ${result.deductedCount} lô nguyên liệu (ưu tiên sắp hết hạn).`
      );
      setCookOpen(false);
      setCookEntryId(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể đánh dấu đã nấu."));
    }
  }

  function openMissingPreview() {
    if (!plan) return;
    setPreviewOpen(true);
  }

  async function confirmGenerateShopping(targetListId: string | null) {
    if (!plan) return;
    try {
      const result = await generateShoppingMutation.mutateAsync({
        planId: plan.id,
        targetListId,
        startDate: missingStart ?? undefined,
        endDate: missingEnd ?? undefined,
      });
      setPreviewOpen(false);
      const listId = result.list?.id;
      const mergedCount = Number(result.mergedCount ?? 0);
      const addedCount = Number(result.addedCount ?? result.itemsAdded ?? 0);
      const detailText =
        mergedCount > 0
          ? `Thêm mới ${addedCount} món, cộng gộp ${mergedCount} món trùng.`
          : `Đã thêm ${addedCount} nguyên liệu còn thiếu vào "${result.list?.title ?? "danh sách"}".`;
      toast.success(
        result.createdNew ? "Đã tạo danh sách mua sắm" : "Đã cập nhật danh sách mua sắm",
        detailText,
        listId
          ? {
              label: "Mở danh sách →",
              onClick: () => router.push(`/shopping?listId=${listId}` as Route),
            }
          : undefined
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể tạo danh sách mua sắm."));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kế hoạch bữa ăn"
        description={
          plan
            ? `Thực đơn tuần ${formatDateVN(plan.startDate)} – ${formatDateVN(plan.endDate)}. Lên lịch nhanh và tự động trừ kho khi đã nấu.`
            : "Lập thực đơn tuần, xem trước nguyên liệu thiếu và tự động trừ kho khi đã nấu."
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSuggestOpen(true)}>
              <Sparkles className="size-4" />
              Đề xuất từ tủ lạnh
            </Button>
            <Button variant="outline" size="sm" onClick={openMissingPreview}>
              <ShoppingCart className="size-4" />
              Mua nguyên liệu thiếu
            </Button>
            <Button size="sm" onClick={() => openAddDialog()}>
              <Plus className="size-4" />
              Thêm món
            </Button>
          </div>
        }
      />

      <Card className="p-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <CalendarDays className="size-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-foreground">
                {periodMode === "daily"
                  ? `Tiến độ ngày ${formatDateVN(selectedDay)}`
                  : "Tiến độ thực đơn tuần này"}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {cookedEntries}/{totalEntries} món đã nấu xong
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:w-64">
            <Progress
              value={cookedPct}
              size="sm"
              variant={cookedPct === 100 && totalEntries > 0 ? "success" : "default"}
              aria-label="Tiến độ nấu ăn"
            />
            <span className="shrink-0 text-xs font-bold text-foreground tabular-nums">
              {cookedPct}%
            </span>
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={periodMode} onValueChange={(val) => setPeriodMode(val as "weekly" | "daily")}>
          <TabsList>
            <TabsTrigger value="weekly">Theo tuần</TabsTrigger>
            <TabsTrigger value="daily">Theo ngày</TabsTrigger>
          </TabsList>
        </Tabs>

        {periodMode === "weekly" ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Tuần trước"
              onClick={() => setWeekStart((prev) => addDaysISO(prev, -7))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant={weekStart === todayISO ? "secondary" : "outline"}
              size="sm"
              onClick={() => setWeekStart(todayISO)}
              className="tabular-nums"
            >
              {formatDateVN(plan?.startDate ?? weekStart).slice(0, 5)} –{" "}
              {formatDateVN(plan?.endDate ?? addDaysISO(weekStart, 6)).slice(0, 5)}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Tuần sau"
              onClick={() => setWeekStart((prev) => addDaysISO(prev, 7))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Label htmlFor="meal-daily-picker" className="text-xs text-muted-foreground">
              Chọn ngày:
            </Label>
            <Input
              id="meal-daily-picker"
              type="date"
              className="w-40"
              value={selectedDay}
              onChange={(e) => {
                if (e.target.value) setSelectedDay(e.target.value);
              }}
            />
          </div>
        )}
      </div>

      {periodMode === "daily" ? (
        <MealDailyGrid
          selectedDay={selectedDay}
          entriesByCell={entriesByCell}
          onAdd={openAddDialog}
          onEdit={openEditDialog}
          onCook={openCookPreview}
          onDelete={deleteEntry}
        />
      ) : (
        <Tabs value={viewMode} onValueChange={(val) => setViewMode(val as "calendar" | "list")}>
          <div className="flex items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="calendar">
                <CalendarDays className="size-4" />
                Lịch tuần
              </TabsTrigger>
              <TabsTrigger value="list">
                <List className="size-4" />
                Theo danh sách
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="calendar" className="mt-4">
            <MealWeeklyMatrix
              loading={loading}
              weekDates={weekDates}
              todayISO={todayISO}
              entriesByCell={entriesByCell}
              onAdd={openAddDialog}
              onEdit={openEditDialog}
              onCook={openCookPreview}
              onDelete={deleteEntry}
            />
          </TabsContent>

          <TabsContent value="list" className="mt-4">
            <MealListView
              loading={loading}
              plan={plan}
              onAddFirst={() => openAddDialog()}
              onEdit={openEditDialog}
              onCook={openCookPreview}
              onDelete={deleteEntry}
            />
          </TabsContent>
        </Tabs>
      )}

      <SuggestMealsDialog
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        recipes={fridgeSuggestedRecipes}
        onPickRecipe={(id) => {
          setSuggestOpen(false);
          openAddDialog(undefined, undefined, id);
        }}
      />
      <MealEntryFormDialog
        idPrefix="edit-meal"
        open={editTarget !== null}
        onOpenChange={(open) => !open && setEditTarget(null)}
        title="Chỉnh sửa bữa ăn"
        description="Đổi ngày, buổi ăn, công thức hoặc khẩu phần cho bữa ăn này."
        submitLabel="Lưu thay đổi"
        submittingLabel="Đang lưu..."
        submitting={updateEntryMutation.isPending}
        onSubmit={saveEditEntry}
        date={editDate}
        setDate={setEditDate}
        slot={editSlot}
        setSlot={setEditSlot}
        recipeId={editRecipeId}
        setRecipeId={setEditRecipeId}
        servings={editServings}
        setServings={setEditServings}
        recipes={recipes}
      />
      <MealEntryFormDialog
        idPrefix="meal"
        open={addOpen}
        onOpenChange={setAddOpen}
        title="Thêm món vào thực đơn"
        description="Chọn ngày, buổi ăn và công thức phù hợp cho gia đình."
        submitLabel="Thêm vào thực đơn"
        submittingLabel="Đang thêm..."
        submitting={addEntryMutation.isPending}
        onSubmit={addEntry}
        date={mealDate}
        setDate={setMealDate}
        slot={mealSlot}
        setSlot={setMealSlot}
        recipeId={recipeId}
        setRecipeId={setRecipeId}
        servings={servings}
        setServings={setServings}
        recipes={recipes}
      />
      <MissingIngredientsDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        scopeLabel={
          periodMode === "daily"
            ? `ngày ${formatDateVN(selectedDay)}`
            : plan
              ? `tuần ${formatDateVN(plan.startDate).slice(0, 5)}–${formatDateVN(plan.endDate).slice(0, 5)}`
              : "thực đơn tuần này"
        }
        loading={loadingMissing}
        items={missingItems}
        generating={generateShoppingMutation.isPending}
        onGenerate={confirmGenerateShopping}
      />
      <CookPreviewDialog
        open={cookOpen}
        onOpenChange={(open) => {
          setCookOpen(open);
          if (!open) setCookEntryId(null);
        }}
        loading={loadingCook}
        preview={cookPreview}
        cooking={cookEntryMutation.isPending}
        onConfirm={confirmCook}
      />
    </div>
  );
}
