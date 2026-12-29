"use client";

import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Cookie,
  List,
  Moon,
  Pencil,
  Plus,
  ShoppingCart,
  Sparkles,
  Sun,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { addDaysISO, cn, formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";

interface MealEntry {
  id: string;
  mealDate: string;
  mealSlot: string;
  servings: number;
  isCooked: boolean;
  recipeId: string;
  recipeTitle: string;
  prepMinutes: number;
}
interface MealPlan {
  id: string;
  startDate: string;
  endDate: string;
  entries: MealEntry[];
}
interface RecipeOption {
  id: string;
  title: string;
  description: string;
  prepMinutes: number;
  matchedCount: number;
  matchRatio: number;
  ingredients: Array<{ displayName: string }>;
}
interface MissingItem {
  name: string;
  requiredQty: number;
  inFridgeQty: number;
  missingQty: number;
  unitLabel: string;
}
interface CookPreview {
  entryId: string;
  recipeTitle: string;
  servings: number;
  deductions: Array<{
    fridgeItemId: string;
    itemName: string;
    expiryDate: string;
    deductQty: number;
    currentQty: number;
    unitLabel: string;
  }>;
}

const SLOTS = [
  {
    key: "breakfast",
    label: "Bữa sáng",
    icon: Coffee,
    tone: "text-muted-foreground bg-surface-sunken",
  },
  { key: "lunch", label: "Bữa trưa", icon: Sun, tone: "text-muted-foreground bg-surface-sunken" },
  { key: "dinner", label: "Bữa tối", icon: Moon, tone: "text-muted-foreground bg-surface-sunken" },
  { key: "snack", label: "Bữa phụ", icon: Cookie, tone: "text-muted-foreground bg-surface-sunken" },
] as const;

const slotLabelMap: Record<string, string> = {
  breakfast: "Bữa sáng",
  lunch: "Bữa trưa",
  dinner: "Bữa tối",
  snack: "Bữa phụ",
};

const weekdayShort = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const weekdayLong = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

function getDateRange(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  let cursor = startDate;
  for (let i = 0; i < 14; i++) {
    result.push(cursor);
    if (cursor >= endDate) break;
    cursor = addDaysISO(cursor, 1);
  }
  return result;
}

function getWeekdayLabel(iso: string, short = false) {
  const d = new Date(`${iso}T00:00:00`);
  const dayIdx = d.getDay();
  return short ? weekdayShort[dayIdx] : weekdayLong[dayIdx];
}

export default function MealPlanPage() {
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [recipes, setRecipes] = useState<RecipeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [periodMode, setPeriodMode] = useState<"weekly" | "daily">("weekly");
  const [selectedDay, setSelectedDay] = useState(formatDateISO(new Date()));

  // Add entry dialog
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [mealDate, setMealDate] = useState(formatDateISO(new Date()));
  const [mealSlot, setMealSlot] = useState("dinner");
  const [recipeId, setRecipeId] = useState("");
  const [servings, setServings] = useState("3");

  // Edit entry dialog
  const [editTarget, setEditTarget] = useState<MealEntry | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editDate, setEditDate] = useState(formatDateISO(new Date()));
  const [editSlot, setEditSlot] = useState("dinner");
  const [editRecipeId, setEditRecipeId] = useState("");
  const [editServings, setEditServings] = useState("3");

  // Suggest from fridge dialog
  const [suggestOpen, setSuggestOpen] = useState(false);

  // Missing ingredients preview
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loadingMissing, setLoadingMissing] = useState(false);
  const [generatingList, setGeneratingList] = useState(false);
  const [missingItems, setMissingItems] = useState<MissingItem[]>([]);

  // Cook deduction preview
  const [cookOpen, setCookOpen] = useState(false);
  const [loadingCook, setLoadingCook] = useState(false);
  const [cooking, setCooking] = useState(false);
  const [cookPreview, setCookPreview] = useState<CookPreview | null>(null);

  const todayISO = useMemo(() => formatDateISO(new Date()), []);

  const load = useCallback(async () => {
    try {
      const [pRes, rRes] = await Promise.all([fetch("/api/meal-plans"), fetch("/api/recipes")]);
      if (pRes.ok) {
        const pj = await pRes.json();
        setPlan(pj.data);
      }
      if (rRes.ok) {
        const rj = await rRes.json();
        setRecipes(rj.data);
        if (rj.data.length > 0 && !recipeId) setRecipeId(rj.data[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [recipeId]);

  useEffect(() => {
    load();
  }, [load]);

  const weekDates = useMemo(() => {
    if (!plan) return getDateRange(todayISO, addDaysISO(todayISO, 6));
    return getDateRange(plan.startDate, plan.endDate);
  }, [plan, todayISO]);

  const visibleEntries = useMemo(() => {
    const all = plan?.entries ?? [];
    if (periodMode === "daily") {
      return all.filter((e) => e.mealDate === selectedDay);
    }
    return all;
  }, [plan, periodMode, selectedDay]);

  const fridgeSuggestedRecipes = useMemo(() => {
    return [...recipes].sort(
      (a, b) => b.matchRatio - a.matchRatio || b.matchedCount - a.matchedCount
    );
  }, [recipes]);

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
      const res = await fetch(`/api/meal-plans/entries/${entryId}`, {
        method: "DELETE",
      });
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
      const res = await fetch(`/api/meal-plans/${plan.id}/missing-ingredients`);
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

  async function confirmGenerateShopping() {
    if (!plan) return;
    setGeneratingList(true);
    try {
      const res = await fetch(`/api/meal-plans/${plan.id}/generate-shopping-list`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) {
        setPreviewOpen(false);
        toast.success(
          "Đã tạo danh sách mua sắm",
          `Đã thêm ${json.data.itemsAdded} nguyên liệu còn thiếu từ thực đơn tuần.`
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

      {/* Week/day progress summary */}
      <Card className="p-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-soft">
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

        {periodMode === "daily" && (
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {SLOTS.map((slot) => {
            const SlotIcon = slot.icon;
            const slotEntries = entriesByCell.get(`${selectedDay}__${slot.key}`) ?? [];
            return (
              <Card key={slot.key}>
                <CardHeader className="flex-row items-center justify-between pb-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "flex size-8 items-center justify-center rounded-lg",
                        slot.tone
                      )}
                    >
                      <SlotIcon className="size-4" />
                    </span>
                    <div>
                      <CardTitle className="text-base">{slot.label}</CardTitle>
                      <CardDescription className="text-xs">
                        {getWeekdayLabel(selectedDay)}, {formatDateVN(selectedDay)}
                      </CardDescription>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openAddDialog(selectedDay, slot.key)}
                  >
                    <Plus className="size-3.5" />
                    Thêm
                  </Button>
                </CardHeader>
                <CardContent>
                  {slotEntries.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border-subtle py-6 text-center text-xs text-muted-foreground">
                      Chưa có món cho {slot.label.toLowerCase()}.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {slotEntries.map((entry) => (
                        <li
                          key={entry.id}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border p-3",
                            entry.isCooked
                              ? "border-success/25 bg-success-subtle/60"
                              : "border-border-subtle bg-surface-sunken/50"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {entry.recipeTitle}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                              {entry.prepMinutes} phút · {entry.servings} khẩu phần
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {entry.isCooked ? (
                              <Badge variant="success">Đã nấu</Badge>
                            ) : (
                              <>
                                <Button
                                  size="icon-sm"
                                  variant="ghost"
                                  title="Chỉnh sửa bữa ăn"
                                  aria-label={`Sửa ${entry.recipeTitle}`}
                                  onClick={() => openEditDialog(entry)}
                                >
                                  <Pencil className="size-3.5" />
                                </Button>
                                <Button
                                  size="icon-sm"
                                  variant="ghost"
                                  title="Đánh dấu đã nấu"
                                  aria-label={`Đánh dấu đã nấu ${entry.recipeTitle}`}
                                  onClick={() => openCookPreview(entry.id)}
                                  className="text-primary hover:bg-secondary"
                                >
                                  <Check className="size-4" />
                                </Button>
                              </>
                            )}
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              title="Xóa món"
                              aria-label={`Xóa ${entry.recipeTitle}`}
                              onClick={() => deleteEntry(entry.id)}
                              className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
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

          {/* Calendar Matrix View */}
          <TabsContent value="calendar" className="mt-4">
            {loading ? (
              <Skeleton className="h-96 w-full rounded-2xl" />
            ) : (
              <Card className="overflow-hidden">
                <ScrollArea orientation="horizontal">
                  <div className="min-w-[860px]">
                    {/* Day headers */}
                    <div
                      className="grid border-b border-border-subtle bg-surface-sunken/70"
                      style={{
                        gridTemplateColumns: `112px repeat(${weekDates.length}, minmax(110px, 1fr))`,
                      }}
                    >
                      <div className="flex items-center p-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Buổi ăn
                      </div>
                      {weekDates.map((iso) => {
                        const isToday = iso === todayISO;
                        return (
                          <div
                            key={iso}
                            className={cn(
                              "border-l border-border-subtle p-2.5 text-center",
                              isToday && "bg-secondary/75"
                            )}
                          >
                            <p
                              className={cn(
                                "text-[11px] font-semibold tracking-wider uppercase",
                                isToday ? "text-primary" : "text-muted-foreground"
                              )}
                            >
                              {getWeekdayLabel(iso, true)}
                            </p>
                            <p
                              className={cn(
                                "mt-0.5 text-xs font-bold tabular-nums",
                                isToday ? "text-primary" : "text-foreground"
                              )}
                            >
                              {formatDateVN(iso).slice(0, 5)}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Rows per meal slot */}
                    {SLOTS.map((slot, slotIdx) => {
                      const SlotIcon = slot.icon;
                      return (
                        <div
                          key={slot.key}
                          className={cn(
                            "grid",
                            slotIdx < SLOTS.length - 1 && "border-b border-border-subtle"
                          )}
                          style={{
                            gridTemplateColumns: `112px repeat(${weekDates.length}, minmax(110px, 1fr))`,
                          }}
                        >
                          <div className="flex items-center gap-2 bg-card p-3">
                            <span
                              className={cn(
                                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                                slot.tone
                              )}
                            >
                              <SlotIcon className="size-3.5" />
                            </span>
                            <span className="text-xs font-semibold text-foreground">
                              {slot.label}
                            </span>
                          </div>

                          {weekDates.map((iso) => {
                            const cellEntries = entriesByCell.get(`${iso}__${slot.key}`) ?? [];
                            const isToday = iso === todayISO;

                            return (
                              <div
                                key={iso}
                                className={cn(
                                  "group relative flex min-h-[92px] flex-col gap-1.5 border-l border-border-subtle p-1.5",
                                  isToday ? "bg-secondary/25" : "bg-card"
                                )}
                              >
                                {cellEntries.map((entry) => (
                                  <div
                                    key={entry.id}
                                    className={cn(
                                      "space-y-1 rounded-xl border p-2 text-xs transition-colors",
                                      entry.isCooked
                                        ? "border-success/25 bg-success-subtle/60"
                                        : "border-border-subtle bg-surface-sunken/70"
                                    )}
                                  >
                                    <p className="line-clamp-2 leading-snug font-semibold text-foreground">
                                      {entry.recipeTitle}
                                    </p>
                                    <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                                      <span className="inline-flex items-center gap-0.5 tabular-nums">
                                        <Clock className="size-2.5" />
                                        {entry.prepMinutes}p
                                      </span>
                                      <div className="flex items-center gap-0.5">
                                        {entry.isCooked ? (
                                          <CheckCircle2
                                            className="size-3.5 text-success"
                                            aria-label="Đã nấu"
                                          />
                                        ) : (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => openEditDialog(entry)}
                                              title="Sửa món"
                                              aria-label={`Sửa ${entry.recipeTitle}`}
                                              className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                            >
                                              <Pencil className="size-3" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => openCookPreview(entry.id)}
                                              title="Đánh dấu đã nấu"
                                              aria-label={`Đánh dấu đã nấu ${entry.recipeTitle}`}
                                              className="cursor-pointer rounded p-0.5 text-primary hover:bg-secondary"
                                            >
                                              <Check className="size-3.5" />
                                            </button>
                                          </>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => deleteEntry(entry.id)}
                                          title="Xóa món"
                                          aria-label={`Xóa ${entry.recipeTitle}`}
                                          className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                                        >
                                          <Trash2 className="size-3" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))}

                                <button
                                  type="button"
                                  onClick={() => openAddDialog(iso, slot.key)}
                                  aria-label={`Thêm món ${slot.label} ngày ${formatDateVN(iso)}`}
                                  className={cn(
                                    "mt-auto flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-transparent py-1 text-[11px] text-muted-foreground transition-all",
                                    cellEntries.length === 0
                                      ? "h-full min-h-[68px] hover:border-primary/35 hover:bg-secondary/40 hover:text-primary"
                                      : "opacity-0 group-hover:opacity-100 hover:border-primary/35 hover:bg-secondary/40 hover:text-primary"
                                  )}
                                >
                                  <Plus className="size-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </Card>
            )}
          </TabsContent>

          {/* Flat List View grouped by date */}
          <TabsContent value="list" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>
                  Danh sách món{" "}
                  {plan ? `${formatDateVN(plan.startDate)} – ${formatDateVN(plan.endDate)}` : ""}
                </CardTitle>
                <CardDescription>
                  Hiển thị dạng danh sách gọn gàng để dễ thao tác trên điện thoại.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-14 w-full rounded-xl" />
                    ))}
                  </div>
                ) : !plan || plan.entries.length === 0 ? (
                  <EmptyState
                    compact
                    icon={UtensilsCrossed}
                    title="Chưa có món nào trong thực đơn tuần"
                    description="Bấm “Thêm món” để bắt đầu lên lịch nấu ăn cho cả nhà."
                    action={
                      <Button size="sm" onClick={() => openAddDialog()}>
                        <Plus className="size-4" />
                        Thêm món đầu tiên
                      </Button>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-border-subtle">
                    {plan.entries.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">
                            {entry.recipeTitle}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {getWeekdayLabel(entry.mealDate)}, {formatDateVN(entry.mealDate)} ·{" "}
                            {slotLabelMap[entry.mealSlot] ?? entry.mealSlot} · {entry.prepMinutes}{" "}
                            phút
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {entry.isCooked ? (
                            <Badge variant="success">Đã nấu xong</Badge>
                          ) : (
                            <>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Sửa ${entry.recipeTitle}`}
                                title="Chỉnh sửa bữa ăn"
                                onClick={() => openEditDialog(entry)}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openCookPreview(entry.id)}
                              >
                                <Check className="size-4" />
                                Đánh dấu đã nấu
                              </Button>
                            </>
                          )}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Xóa ${entry.recipeTitle}`}
                            title="Xóa món khỏi thực đơn"
                            onClick={() => deleteEntry(entry.id)}
                            className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* Dialog: Đề xuất bữa ăn từ thực phẩm trong tủ lạnh */}
      <Dialog open={suggestOpen} onOpenChange={setSuggestOpen}>
        <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Đề xuất bữa ăn từ tủ lạnh</DialogTitle>
            <DialogDescription>
              Xếp hạng các công thức theo tỷ lệ nguyên liệu đang sẵn có trong tủ lạnh gia đình bạn.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {fridgeSuggestedRecipes.length === 0 ? (
              <EmptyState
                compact
                icon={UtensilsCrossed}
                title="Chưa có công thức khả dụng"
                description="Thêm công thức hoặc dùng trang Gợi ý AI để tìm món phù hợp."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {fridgeSuggestedRecipes.slice(0, 6).map((r) => {
                  const pct = Math.round((r.matchRatio ?? 0) * 100);
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-sm font-semibold text-foreground">{r.title}</p>
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {r.description}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] tabular-nums">
                          <Badge variant={pct >= 70 ? "success" : pct >= 40 ? "warning" : "muted"}>
                            Khớp {pct}% ({r.matchedCount}/{r.ingredients?.length ?? 0})
                          </Badge>
                          <span className="text-muted-foreground">{r.prepMinutes} phút</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSuggestOpen(false);
                          openAddDialog(undefined, undefined, r.id);
                        }}
                      >
                        <Plus className="size-3.5" />
                        Chọn
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </DialogBody>
          <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
            <Link href="/ai-suggest" className="text-xs font-medium text-primary hover:underline">
              Mở Gợi ý món ăn AI nâng cao →
            </Link>
            <Button variant="outline" size="sm" onClick={() => setSuggestOpen(false)}>
              Đóng
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Chỉnh sửa bữa ăn trong thực đơn */}
      <Dialog open={editTarget !== null} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Chỉnh sửa bữa ăn</DialogTitle>
            <DialogDescription>
              Đổi ngày, buổi ăn, công thức hoặc khẩu phần cho bữa ăn này.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditEntry} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-meal-date">Ngày</Label>
                  <Input
                    id="edit-meal-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-meal-slot">Buổi ăn</Label>
                  <Select
                    value={editSlot}
                    items={{
                      breakfast: "Bữa sáng",
                      lunch: "Bữa trưa",
                      dinner: "Bữa tối",
                      snack: "Bữa phụ",
                    }}
                    onValueChange={(val) => {
                      if (val) setEditSlot(val);
                    }}
                  >
                    <SelectTrigger id="edit-meal-slot">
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
              <div className="space-y-1.5">
                <Label htmlFor="edit-meal-recipe">Công thức món ăn</Label>
                <Select
                  value={editRecipeId}
                  items={recipes.map((r) => ({ value: r.id, label: r.title }))}
                  onValueChange={(val) => {
                    if (val) setEditRecipeId(val);
                  }}
                >
                  <SelectTrigger id="edit-meal-recipe">
                    <SelectValue placeholder="Chọn công thức" />
                  </SelectTrigger>
                  <SelectContent>
                    {recipes.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-meal-servings">Khẩu phần</Label>
                <Input
                  id="edit-meal-servings"
                  type="number"
                  min={1}
                  max={20}
                  value={editServings}
                  onChange={(e) => setEditServings(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingEdit || !editRecipeId}>
                  {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Thêm món vào thực đơn */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm món vào thực đơn</DialogTitle>
            <DialogDescription>
              Chọn ngày, buổi ăn và công thức phù hợp cho gia đình.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={addEntry} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="meal-date">Ngày</Label>
                  <Input
                    id="meal-date"
                    type="date"
                    value={mealDate}
                    onChange={(e) => setMealDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="meal-slot">Buổi ăn</Label>
                  <Select
                    value={mealSlot}
                    items={{
                      breakfast: "Bữa sáng",
                      lunch: "Bữa trưa",
                      dinner: "Bữa tối",
                      snack: "Bữa phụ",
                    }}
                    onValueChange={(val) => {
                      if (val) setMealSlot(val);
                    }}
                  >
                    <SelectTrigger id="meal-slot">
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
              <div className="space-y-1.5">
                <Label htmlFor="meal-recipe">Công thức món ăn</Label>
                <Select
                  value={recipeId}
                  items={recipes.map((r) => ({ value: r.id, label: r.title }))}
                  onValueChange={(val) => {
                    if (val) setRecipeId(val);
                  }}
                >
                  <SelectTrigger id="meal-recipe">
                    <SelectValue placeholder="Chọn công thức" />
                  </SelectTrigger>
                  <SelectContent>
                    {recipes.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="meal-servings">Khẩu phần</Label>
                <Input
                  id="meal-servings"
                  type="number"
                  min={1}
                  max={20}
                  value={servings}
                  onChange={(e) => setServings(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={adding || !recipeId}>
                  {adding ? "Đang thêm..." : "Thêm vào thực đơn"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Xem trước nguyên liệu còn thiếu */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="flex max-h-[80dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Nguyên liệu còn thiếu so với tủ lạnh</DialogTitle>
            <DialogDescription>
              Xác nhận để hệ thống tự tạo danh sách mua sắm cho các món chưa nấu.
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            {loadingMissing ? (
              <div className="space-y-2 py-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-xl" />
                ))}
              </div>
            ) : missingItems.length === 0 ? (
              <EmptyState
                compact
                icon={CheckCircle2}
                title="Đủ nguyên liệu rồi!"
                description="Tủ lạnh hiện đã có đủ toàn bộ nguyên liệu cho thực đơn tuần này."
              />
            ) : (
              <ul className="divide-y divide-border-subtle text-sm">
                {missingItems.map((m) => (
                  <li
                    key={`${m.name}-${m.unitLabel}`}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{m.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Cần {formatQuantity(m.requiredQty)} {m.unitLabel} · Đang có{" "}
                        {formatQuantity(m.inFridgeQty)} {m.unitLabel}
                      </p>
                    </div>
                    <Badge variant="warning" className="tabular-nums">
                      Thiếu {formatQuantity(m.missingQty)} {m.unitLabel}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </DialogBody>

          <div className="flex justify-end gap-2 pt-3">
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>
              Đóng
            </Button>
            {!loadingMissing && missingItems.length > 0 && (
              <Button onClick={confirmGenerateShopping} disabled={generatingList}>
                {generatingList ? "Đang tạo..." : "Tạo danh sách mua sắm"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Xem trước nguyên liệu sẽ trừ khi đánh dấu Đã nấu */}
      <Dialog open={cookOpen} onOpenChange={setCookOpen}>
        <DialogContent className="flex max-h-[80dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Xác nhận đã nấu & trừ kho</DialogTitle>
            <DialogDescription>
              {cookPreview
                ? `Món "${cookPreview.recipeTitle}" (${cookPreview.servings} khẩu phần). Hệ thống ưu tiên trừ các lô sắp hết hạn trước (FIFO).`
                : "Đang đối chiếu tồn kho trong tủ lạnh..."}
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            {loadingCook ? (
              <div className="space-y-2 py-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-xl" />
                ))}
              </div>
            ) : !cookPreview || cookPreview.deductions.length === 0 ? (
              <EmptyState
                compact
                icon={UtensilsCrossed}
                title="Không có lô nguyên liệu khớp để trừ"
                description="Bạn vẫn có thể xác nhận đã nấu để cập nhật tiến độ thực đơn."
              />
            ) : (
              <ul className="divide-y divide-border-subtle text-sm">
                {cookPreview.deductions.map((d) => (
                  <li
                    key={d.fridgeItemId}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{d.itemName}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        HSD {formatDateVN(d.expiryDate)} · Hiện có {formatQuantity(d.currentQty)}{" "}
                        {d.unitLabel}
                      </p>
                    </div>
                    <Badge variant="default" className="tabular-nums">
                      Trừ {formatQuantity(d.deductQty)} {d.unitLabel}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </DialogBody>

          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setCookOpen(false)}>
              Hủy
            </Button>
            <Button onClick={confirmCook} disabled={loadingCook || cooking}>
              {cooking ? "Đang cập nhật..." : "Xác nhận đã nấu"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
