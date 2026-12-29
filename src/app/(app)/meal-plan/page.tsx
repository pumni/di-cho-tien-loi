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
import { useCallback, useEffect, useMemo, useState } from "react";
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
  type CookPreview,
  getMealDateRange,
  type MealEntry,
  type MealPlan,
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
import { addDaysISO, formatDateISO, formatDateVN } from "@/lib/utils";

export default function MealPlanPage() {
  const router = useRouter();
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [recipes, setRecipes] = useState<RecipeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [periodMode, setPeriodMode] = useState<"weekly" | "daily">("weekly");
  const [selectedDay, setSelectedDay] = useState(formatDateISO(new Date()));

  const todayISO = useMemo(() => formatDateISO(new Date()), []);
  const [weekStart, setWeekStart] = useState(todayISO);

  // Add entry dialog
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [mealDate, setMealDate] = useState(todayISO);
  const [mealSlot, setMealSlot] = useState("dinner");
  const [recipeId, setRecipeId] = useState("");
  const [servings, setServings] = useState("3");

  // Edit entry dialog
  const [editTarget, setEditTarget] = useState<MealEntry | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editDate, setEditDate] = useState(todayISO);
  const [editSlot, setEditSlot] = useState("dinner");
  const [editRecipeId, setEditRecipeId] = useState("");
  const [editServings, setEditServings] = useState("3");

  // Suggest, Missing, Cook dialogs
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loadingMissing, setLoadingMissing] = useState(false);
  const [generatingList, setGeneratingList] = useState(false);
  const [missingItems, setMissingItems] = useState<MissingItem[]>([]);

  const [cookOpen, setCookOpen] = useState(false);
  const [loadingCook, setLoadingCook] = useState(false);
  const [cooking, setCooking] = useState(false);
  const [cookPreview, setCookPreview] = useState<CookPreview | null>(null);

  const load = useCallback(async () => {
    try {
      const endISO = addDaysISO(weekStart, 6);
      const [pRes, rRes] = await Promise.all([
        fetch(`/api/meal-plans?startDate=${weekStart}&endDate=${endISO}`),
        fetch("/api/recipes"),
      ]);
      if (pRes.ok) {
        const pj = await pRes.json();
        setPlan(pj.data);
      }
      if (rRes.ok) {
        const rj = await rRes.json();
        const loadedRecipes: RecipeOption[] = rj.data ?? [];
        setRecipes(loadedRecipes);
        if (loadedRecipes.length > 0) {
          setRecipeId((prev) => prev || loadedRecipes[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const endISO = addDaysISO(weekStart, 6);
    if (selectedDay < weekStart || selectedDay > endISO) {
      setSelectedDay(weekStart);
    }
  }, [weekStart, selectedDay]);

  const weekDates = useMemo(
    () =>
      plan
        ? getMealDateRange(plan.startDate, plan.endDate)
        : getMealDateRange(todayISO, addDaysISO(todayISO, 6)),
    [plan, todayISO]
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
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/meal-plans/entries/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mealDate: editDate,
          mealSlot: editSlot,
          recipeId: editRecipeId,
          servings: Math.max(1, Number(editServings) || 2),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã cập nhật bữa ăn trong thực đơn.");
        setEditTarget(null);
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật bữa ăn.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!plan || !recipeId) return;
    setAdding(true);
    try {
      const res = await fetch(`/api/meal-plans/${plan.id}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mealDate,
          mealSlot,
          recipeId,
          servings: Math.max(1, Number(servings) || 3),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã thêm món vào thực đơn.");
        setAddOpen(false);
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm món vào thực đơn.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setAdding(false);
    }
  }

  async function deleteEntry(entryId: string) {
    try {
      const res = await fetch(`/api/meal-plans/entries/${entryId}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Đã xóa món khỏi thực đơn.");
        await load();
      } else {
        toast.error("Không thể xóa món khỏi thực đơn.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    }
  }

  async function openCookPreview(entryId: string) {
    setCookOpen(true);
    setLoadingCook(true);
    setCookPreview(null);
    try {
      const res = await fetch(`/api/meal-plans/entries/${entryId}/cook`);
      if (!res.ok) {
        toast.error("Không thể tải thông tin nguyên liệu sẽ trừ.");
        setCookOpen(false);
        return;
      }
      const json = await res.json();
      setCookPreview(json.data);
    } catch {
      toast.error("Không thể kết nối máy chủ.");
      setCookOpen(false);
    } finally {
      setLoadingCook(false);
    }
  }

  async function confirmCook() {
    if (!cookPreview) return;
    setCooking(true);
    try {
      const res = await fetch(`/api/meal-plans/entries/${cookPreview.entryId}/cook`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(
          "Đã hoàn thành bữa ăn!",
          `Hệ thống tự động trừ ${json.data.deductedCount} lô nguyên liệu (ưu tiên sắp hết hạn).`
        );
        setCookOpen(false);
        setCookPreview(null);
        await load();
        router.refresh();
      } else {
        toast.error(json?.error?.message ?? "Không thể đánh dấu đã nấu.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setCooking(false);
    }
  }

  async function openMissingPreview() {
    if (!plan) return;
    setLoadingMissing(true);
    setPreviewOpen(true);
    try {
      const params =
        periodMode === "daily"
          ? `startDate=${selectedDay}&endDate=${selectedDay}`
          : `startDate=${plan.startDate}&endDate=${plan.endDate}`;
      const res = await fetch(`/api/meal-plans/${plan.id}/missing-ingredients?${params}`);
      if (!res.ok) {
        toast.error("Không thể kiểm tra nguyên liệu còn thiếu.");
        return;
      }
      const json = await res.json();
      setMissingItems(json.data ?? []);
    } finally {
      setLoadingMissing(false);
    }
  }

  async function confirmGenerateShopping(targetListId: string | null) {
    if (!plan) return;
    setGeneratingList(true);
    try {
      const bodyPayload =
        periodMode === "daily"
          ? { targetListId, startDate: selectedDay, endDate: selectedDay }
          : { targetListId, startDate: plan.startDate, endDate: plan.endDate };
      const res = await fetch(`/api/meal-plans/${plan.id}/generate-shopping-list`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json();
      if (res.ok) {
        setPreviewOpen(false);
        const listId = json.data?.list?.id as string | undefined;
        const mergedCount = Number(json.data?.mergedCount ?? 0);
        const addedCount = Number(json.data?.addedCount ?? json.data?.itemsAdded ?? 0);
        const detailText =
          mergedCount > 0
            ? `Thêm mới ${addedCount} món, cộng gộp ${mergedCount} món trùng.`
            : `Đã thêm ${addedCount} nguyên liệu còn thiếu vào "${json.data?.list?.title ?? "danh sách"}".`;
        toast.success(
          json.data?.createdNew ? "Đã tạo danh sách mua sắm" : "Đã cập nhật danh sách mua sắm",
          detailText,
          listId
            ? {
                label: "Mở danh sách →",
                onClick: () => router.push(`/shopping?listId=${listId}` as Route),
              }
            : undefined
        );
      } else {
        toast.error(json?.error?.message ?? "Không thể tạo danh sách mua sắm.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setGeneratingList(false);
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
        submitting={savingEdit}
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
        submitting={adding}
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
        generating={generatingList}
        onGenerate={confirmGenerateShopping}
      />
      <CookPreviewDialog
        open={cookOpen}
        onOpenChange={setCookOpen}
        loading={loadingCook}
        preview={cookPreview}
        cooking={cooking}
        onConfirm={confirmCook}
      />
    </div>
  );
}
