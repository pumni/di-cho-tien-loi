"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Cookie,
  List,
  Moon,
  Plus,
  ShoppingCart,
  Sun,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Progress,
  Select,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  addDaysISO,
  cn,
  formatDateISO,
  formatDateVN,
  formatQuantity,
} from "@/lib/utils";

interface MealEntry {
  id: string;
  mealDate: string;
  mealSlot: string;
  servings: number;
  isCooked: boolean;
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
}
interface MissingItem {
  name: string;
  requiredQty: number;
  inFridgeQty: number;
  missingQty: number;
  unitLabel: string;
}

const SLOTS = [
  { key: "breakfast", label: "Bữa sáng", icon: Coffee, tone: "text-muted-foreground bg-surface-sunken" },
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
const weekdayLong = [
  "Chủ nhật",
  "Thứ hai",
  "Thứ ba",
  "Thứ tư",
  "Thứ năm",
  "Thứ sáu",
  "Thứ bảy",
];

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

  // Add entry dialog
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [mealDate, setMealDate] = useState(formatDateISO(new Date()));
  const [mealSlot, setMealSlot] = useState("dinner");
  const [recipeId, setRecipeId] = useState("");
  const [servings, setServings] = useState("3");

  // Missing ingredients preview
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loadingMissing, setLoadingMissing] = useState(false);
  const [generatingList, setGeneratingList] = useState(false);
  const [missingItems, setMissingItems] = useState<MissingItem[]>([]);

  const todayISO = useMemo(() => formatDateISO(new Date()), []);

  const load = useCallback(async () => {
    try {
      const [pRes, rRes] = await Promise.all([
        fetch("/api/meal-plans"),
        fetch("/api/recipes"),
      ]);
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

  const totalEntries = plan?.entries.length ?? 0;
  const cookedEntries = plan?.entries.filter((e) => e.isCooked).length ?? 0;
  const cookedPct =
    totalEntries > 0 ? Math.round((cookedEntries / totalEntries) * 100) : 0;

  function openAddDialog(presetDate?: string, presetSlot?: string) {
    setMealDate(presetDate ?? todayISO);
    setMealSlot(presetSlot ?? "dinner");
    setAddOpen(true);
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

  async function markCooked(entryId: string) {
    try {
      const res = await fetch(`/api/meal-plans/entries/${entryId}/cook`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(
          "Đã hoàn thành bữa ăn!",
          `Hệ thống tự động trừ ${json.data.deductedCount} nguyên liệu khỏi tủ lạnh.`
        );
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể đánh dấu đã nấu.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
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
            <Button variant="outline" size="sm" onClick={openMissingPreview}>
              <ShoppingCart className="h-4 w-4" />
              Mua nguyên liệu thiếu
            </Button>
            <Button size="sm" onClick={() => openAddDialog()}>
              <Plus className="h-4 w-4" />
              Thêm món
            </Button>
          </div>
        }
      />

      {/* Week progress summary */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-card text-primary shadow-soft shrink-0">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-foreground">
                Tiến độ thực đơn tuần này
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
              aria-label="Tiến độ nấu ăn trong tuần"
            />
            <span className="text-xs font-bold text-foreground tabular-nums shrink-0">
              {cookedPct}%
            </span>
          </div>
        </div>
      </Card>

      <Tabs
        value={viewMode}
        onValueChange={(val) => setViewMode(val as "calendar" | "list")}
      >
        <div className="flex items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="calendar">
              <CalendarDays className="h-4 w-4" />
              Lịch tuần
            </TabsTrigger>
            <TabsTrigger value="list">
              <List className="h-4 w-4" />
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
              <div className="overflow-x-auto">
                <div className="min-w-[860px]">
                  {/* Day headers */}
                  <div
                    className="grid border-b border-border-subtle bg-surface-sunken/70"
                    style={{
                      gridTemplateColumns: `112px repeat(${weekDates.length}, minmax(110px, 1fr))`,
                    }}
                  >
                    <div className="p-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center">
                      Buổi ăn
                    </div>
                    {weekDates.map((iso) => {
                      const isToday = iso === todayISO;
                      return (
                        <div
                          key={iso}
                          className={cn(
                            "p-2.5 text-center border-l border-border-subtle",
                            isToday && "bg-secondary/75"
                          )}
                        >
                          <p
                            className={cn(
                              "text-[11px] font-semibold uppercase tracking-wider",
                              isToday ? "text-primary" : "text-muted-foreground"
                            )}
                          >
                            {getWeekdayLabel(iso, true)}
                          </p>
                          <p
                            className={cn(
                              "text-xs font-bold mt-0.5 tabular-nums",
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
                        <div className="p-3 flex items-center gap-2 bg-card">
                          <span
                            className={cn(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                              slot.tone
                            )}
                          >
                            <SlotIcon className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-xs font-semibold text-foreground">
                            {slot.label}
                          </span>
                        </div>

                        {weekDates.map((iso) => {
                          const cellEntries =
                            entriesByCell.get(`${iso}__${slot.key}`) ?? [];
                          const isToday = iso === todayISO;

                          return (
                            <div
                              key={iso}
                              className={cn(
                                "group relative min-h-[92px] border-l border-border-subtle p-1.5 flex flex-col gap-1.5",
                                isToday ? "bg-secondary/25" : "bg-card"
                              )}
                            >
                              {cellEntries.map((entry) => (
                                <div
                                  key={entry.id}
                                  className={cn(
                                    "rounded-xl border p-2 text-xs space-y-1 transition-colors",
                                    entry.isCooked
                                      ? "border-success/25 bg-success-subtle/60"
                                      : "border-border-subtle bg-surface-sunken/70"
                                  )}
                                >
                                  <p className="font-semibold text-foreground leading-snug line-clamp-2">
                                    {entry.recipeTitle}
                                  </p>
                                  <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                                      <Clock className="h-2.5 w-2.5" />
                                      {entry.prepMinutes}p
                                    </span>
                                    <div className="flex items-center gap-0.5">
                                      {entry.isCooked ? (
                                        <CheckCircle2
                                          className="h-3.5 w-3.5 text-success"
                                          aria-label="Đã nấu"
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => markCooked(entry.id)}
                                          title="Đánh dấu đã nấu"
                                          aria-label={`Đánh dấu đã nấu ${entry.recipeTitle}`}
                                          className="rounded p-0.5 text-primary hover:bg-secondary cursor-pointer"
                                        >
                                          <Check className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => deleteEntry(entry.id)}
                                        title="Xóa món"
                                        aria-label={`Xóa ${entry.recipeTitle}`}
                                        className="rounded p-0.5 text-muted-foreground hover:text-destructive hover:bg-destructive-subtle cursor-pointer"
                                      >
                                        <Trash2 className="h-3 w-3" />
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
                                  "mt-auto flex items-center justify-center rounded-lg border border-dashed border-transparent py-1 text-[11px] text-muted-foreground transition-all cursor-pointer",
                                  cellEntries.length === 0
                                    ? "h-full min-h-[68px] hover:border-primary/35 hover:bg-secondary/40 hover:text-primary"
                                    : "opacity-0 group-hover:opacity-100 hover:border-primary/35 hover:bg-secondary/40 hover:text-primary"
                                )}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* Flat List View grouped by date */}
        <TabsContent value="list" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Danh sách món{" "}
                {plan
                  ? `${formatDateVN(plan.startDate)} – ${formatDateVN(plan.endDate)}`
                  : ""}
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
                      <Plus className="h-4 w-4" />
                      Thêm món đầu tiên
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {plan.entries.map((entry) => (
                    <li
                      key={entry.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">
                          {entry.recipeTitle}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {getWeekdayLabel(entry.mealDate)},{" "}
                          {formatDateVN(entry.mealDate)} ·{" "}
                          {slotLabelMap[entry.mealSlot] ?? entry.mealSlot} ·{" "}
                          {entry.prepMinutes} phút
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {entry.isCooked ? (
                          <Badge variant="success">Đã nấu xong</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => markCooked(entry.id)}
                          >
                            <Check className="h-4 w-4" />
                            Đánh dấu đã nấu
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Xóa ${entry.recipeTitle}`}
                          title="Xóa món khỏi thực đơn"
                          onClick={() => deleteEntry(entry.id)}
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive-subtle"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Dialog: Thêm món vào thực đơn */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Thêm món vào thực đơn</DialogTitle>
            <DialogDescription>
              Chọn ngày, buổi ăn và công thức phù hợp cho gia đình.
            </DialogDescription>
          </DialogHeader>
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
                  id="meal-slot"
                  value={mealSlot}
                  onChange={(e) => setMealSlot(e.target.value)}
                >
                  <option value="breakfast">Bữa sáng</option>
                  <option value="lunch">Bữa trưa</option>
                  <option value="dinner">Bữa tối</option>
                  <option value="snack">Bữa phụ</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="meal-recipe">Công thức món ăn</Label>
              <Select
                id="meal-recipe"
                value={recipeId}
                onChange={(e) => setRecipeId(e.target.value)}
              >
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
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
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={adding || !recipeId}>
                {adding ? "Đang thêm..." : "Thêm vào thực đơn"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Xem trước nguyên liệu còn thiếu */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nguyên liệu còn thiếu so với tủ lạnh</DialogTitle>
            <DialogDescription>
              Xác nhận để hệ thống tự tạo danh sách mua sắm cho các món chưa nấu.
            </DialogDescription>
          </DialogHeader>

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
              {missingItems.map((m, idx) => (
                <li
                  key={idx}
                  className="py-2.5 flex items-center justify-between gap-2"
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
    </div>
  );
}
