"use client";

import { Check, CheckCircle2, Clock, Pencil, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatDateVN } from "@/lib/utils";
import {
  getMealWeekdayLabel,
  MEAL_SLOTS,
  type MealEntry,
  type MealPlan,
  mealSlotLabelMap,
} from "./types";

export function MealDailyGrid({
  selectedDay,
  entriesByCell,
  onAdd,
  onEdit,
  onCook,
  onDelete,
}: {
  selectedDay: string;
  entriesByCell: Map<string, MealEntry[]>;
  onAdd: (date: string, slot: string) => void;
  onEdit: (entry: MealEntry) => void;
  onCook: (entryId: string) => void;
  onDelete: (entryId: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {MEAL_SLOTS.map((slot) => {
        const SlotIcon = slot.icon;
        const slotEntries = entriesByCell.get(`${selectedDay}__${slot.key}`) ?? [];
        return (
          <Card key={slot.key}>
            <CardHeader className="flex-row items-center justify-between pb-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn("flex size-8 items-center justify-center rounded-lg", slot.tone)}
                >
                  <SlotIcon className="size-4" />
                </span>
                <div>
                  <CardTitle className="text-base">{slot.label}</CardTitle>
                  <CardDescription className="text-xs">
                    {getMealWeekdayLabel(selectedDay)}, {formatDateVN(selectedDay)}
                  </CardDescription>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => onAdd(selectedDay, slot.key)}>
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
                          : "border-border-subtle bg-surface-sunken/50 dark:bg-muted/70"
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {entry.recipeTitle}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                          <span>
                            {entry.prepMinutes} phút · {entry.servings} khẩu phần
                          </span>
                          {!entry.isCooked && entry.missingCount !== undefined && (
                            <Badge
                              variant={entry.missingCount === 0 ? "success" : "warning"}
                              className="px-1.5 py-0 text-[10px]"
                            >
                              {entry.missingCount === 0 ? "Đủ đồ" : `Thiếu ${entry.missingCount}`}
                            </Badge>
                          )}
                          {!entry.isCooked && entry.hasExpiring && (
                            <Badge variant="warm" className="px-1.5 py-0 text-[10px]">
                              Ưu tiên HSD
                            </Badge>
                          )}
                        </div>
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
                              onClick={() => onEdit(entry)}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              title="Đánh dấu đã nấu"
                              aria-label={`Đánh dấu đã nấu ${entry.recipeTitle}`}
                              onClick={() => onCook(entry.id)}
                              className="text-primary hover:bg-secondary"
                            >
                              <Check className="size-4" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              title="Xóa món"
                              aria-label={`Xóa ${entry.recipeTitle}`}
                              onClick={() => onDelete(entry.id)}
                              className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </>
                        )}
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
  );
}

export function MealWeeklyMatrix({
  loading,
  weekDates,
  todayISO,
  entriesByCell,
  onAdd,
  onEdit,
  onCook,
  onDelete,
}: {
  loading: boolean;
  weekDates: string[];
  todayISO: string;
  entriesByCell: Map<string, MealEntry[]>;
  onAdd: (date: string, slot: string) => void;
  onEdit: (entry: MealEntry) => void;
  onCook: (entryId: string) => void;
  onDelete: (entryId: string) => void;
}) {
  if (loading) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }

  return (
    <Card className="overflow-hidden">
      <ScrollArea orientation="horizontal">
        <div className="min-w-[860px]">
          <div
            className="grid border-b border-border-subtle bg-surface-sunken/70"
            style={{ gridTemplateColumns: `112px repeat(${weekDates.length}, minmax(110px, 1fr))` }}
          >
            <div className="flex items-center p-3 text-xs font-medium text-muted-foreground">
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
                      "text-[11px] font-semibold",
                      isToday ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {getMealWeekdayLabel(iso, true)}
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

          {MEAL_SLOTS.map((slot, slotIdx) => {
            const SlotIcon = slot.icon;
            return (
              <div
                key={slot.key}
                className={cn(
                  "grid",
                  slotIdx < MEAL_SLOTS.length - 1 && "border-b border-border-subtle"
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
                  <span className="text-xs font-semibold text-foreground">{slot.label}</span>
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
                            "space-y-1 rounded-lg border p-2 text-xs transition-colors",
                            entry.isCooked
                              ? "border-success/25 bg-success-subtle/60"
                              : "border-border-subtle bg-surface-sunken/70 dark:bg-muted/75"
                          )}
                        >
                          <p className="line-clamp-2 leading-snug font-semibold text-foreground">
                            {entry.recipeTitle}
                          </p>
                          {!entry.isCooked && entry.missingCount !== undefined && (
                            <div className="flex flex-wrap gap-1">
                              <span
                                className={cn(
                                  "rounded px-1 py-0 text-[9px] font-semibold",
                                  entry.missingCount === 0
                                    ? "bg-success-subtle text-success"
                                    : "bg-warning-subtle text-warning"
                                )}
                              >
                                {entry.missingCount === 0 ? "Đủ" : `Thiếu ${entry.missingCount}`}
                              </span>
                              {entry.hasExpiring && (
                                <span className="rounded bg-warm-subtle px-1 py-0 text-[9px] font-semibold text-warm">
                                  HSD
                                </span>
                              )}
                            </div>
                          )}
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
                                    onClick={() => onEdit(entry)}
                                    title="Sửa món"
                                    aria-label={`Sửa ${entry.recipeTitle}`}
                                    className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                  >
                                    <Pencil className="size-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onCook(entry.id)}
                                    title="Đánh dấu đã nấu"
                                    aria-label={`Đánh dấu đã nấu ${entry.recipeTitle}`}
                                    className="cursor-pointer rounded p-0.5 text-primary hover:bg-secondary"
                                  >
                                    <Check className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDelete(entry.id)}
                                    title="Xóa món"
                                    aria-label={`Xóa ${entry.recipeTitle}`}
                                    className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                                  >
                                    <Trash2 className="size-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => onAdd(iso, slot.key)}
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
  );
}

export function MealListView({
  loading,
  plan,
  onAddFirst,
  onEdit,
  onCook,
  onDelete,
}: {
  loading: boolean;
  plan: MealPlan | null;
  onAddFirst: () => void;
  onEdit: (entry: MealEntry) => void;
  onCook: (entryId: string) => void;
  onDelete: (entryId: string) => void;
}) {
  return (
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
              <Button size="sm" onClick={onAddFirst}>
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
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-foreground">{entry.recipeTitle}</p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>
                      {getMealWeekdayLabel(entry.mealDate)}, {formatDateVN(entry.mealDate)} ·{" "}
                      {mealSlotLabelMap[entry.mealSlot] ?? entry.mealSlot} · {entry.prepMinutes}{" "}
                      phút
                    </span>
                    {!entry.isCooked && entry.missingCount !== undefined && (
                      <Badge
                        variant={entry.missingCount === 0 ? "success" : "warning"}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {entry.missingCount === 0 ? "Đủ đồ" : `Thiếu ${entry.missingCount}`}
                      </Badge>
                    )}
                    {!entry.isCooked && entry.hasExpiring && (
                      <Badge variant="warm" className="px-1.5 py-0 text-[10px]">
                        Ưu tiên HSD
                      </Badge>
                    )}
                  </div>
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
                        onClick={() => onEdit(entry)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => onCook(entry.id)}>
                        <Check className="size-4" />
                        Đánh dấu đã nấu
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Xóa ${entry.recipeTitle}`}
                        title="Xóa món khỏi thực đơn"
                        onClick={() => onDelete(entry.id)}
                        className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
