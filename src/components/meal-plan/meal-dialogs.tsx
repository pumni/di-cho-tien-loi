"use client";

import { AlertTriangle, CheckCircle2, Plus, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import {
  NEW_LIST_VALUE,
  TargetListPicker,
  useShoppingListOptions,
} from "@/components/shopping/target-list-picker";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateVN, formatQuantity } from "@/lib/utils";
import type { CookPreview, MissingItem, RecipeOption } from "./types";

export function MealEntryFormDialog({
  idPrefix,
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  submittingLabel,
  submitting,
  onSubmit,
  date,
  setDate,
  slot,
  setSlot,
  recipeId,
  setRecipeId,
  servings,
  setServings,
  recipes,
}: {
  idPrefix: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  submittingLabel: string;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
  date: string;
  setDate: (v: string) => void;
  slot: string;
  setSlot: (v: string) => void;
  recipeId: string;
  setRecipeId: (v: string) => void;
  servings: string;
  setServings: (v: string) => void;
  recipes: RecipeOption[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-date`}>Ngày</Label>
                <Input
                  id={`${idPrefix}-date`}
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-slot`}>Buổi ăn</Label>
                <Select
                  value={slot}
                  items={{
                    breakfast: "Bữa sáng",
                    lunch: "Bữa trưa",
                    dinner: "Bữa tối",
                    snack: "Bữa phụ",
                  }}
                  onValueChange={(val) => {
                    if (val) setSlot(val);
                  }}
                >
                  <SelectTrigger id={`${idPrefix}-slot`}>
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
              <Label htmlFor={`${idPrefix}-recipe`}>Công thức món ăn</Label>
              <Select
                value={recipeId}
                items={recipes.map((r) => ({ value: r.id, label: r.title }))}
                onValueChange={(val) => {
                  if (val) setRecipeId(val);
                }}
              >
                <SelectTrigger id={`${idPrefix}-recipe`}>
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
              <Label htmlFor={`${idPrefix}-servings`}>Khẩu phần</Label>
              <Input
                id={`${idPrefix}-servings`}
                type="number"
                min={1}
                max={20}
                value={servings}
                onChange={(e) => setServings(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={submitting || !recipeId}>
                {submitting ? submittingLabel : submitLabel}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function SuggestMealsDialog({
  open,
  onOpenChange,
  recipes,
  onPickRecipe,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipes: RecipeOption[];
  onPickRecipe: (recipeId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Đề xuất bữa ăn từ tủ lạnh</DialogTitle>
          <DialogDescription>
            Xếp hạng các công thức theo tỷ lệ nguyên liệu đang sẵn có trong tủ lạnh gia đình bạn.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {recipes.length === 0 ? (
            <EmptyState
              compact
              icon={UtensilsCrossed}
              title="Chưa có công thức khả dụng"
              description="Thêm công thức hoặc dùng trang Gợi ý AI để tìm món phù hợp."
            />
          ) : (
            <ul className="divide-y divide-border-subtle">
              {recipes.slice(0, 6).map((r) => {
                const pct = Math.round((r.matchRatio ?? 0) * 100);
                return (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-semibold text-foreground">{r.title}</p>
                      <p className="line-clamp-1 text-xs text-muted-foreground">{r.description}</p>
                      <div className="flex items-center gap-2 text-[11px] tabular-nums">
                        <Badge variant={pct >= 70 ? "success" : pct >= 40 ? "warning" : "muted"}>
                          Khớp {pct}% ({r.matchedCount}/{r.ingredients?.length ?? 0})
                        </Badge>
                        <span className="text-muted-foreground">{r.prepMinutes} phút</span>
                      </div>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => onPickRecipe(r.id)}>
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
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MissingIngredientsDialog({
  open,
  onOpenChange,
  scopeLabel,
  loading,
  items,
  generating,
  onGenerate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scopeLabel?: string;
  loading: boolean;
  items: MissingItem[];
  generating: boolean;
  onGenerate: (targetListId: string | null) => void;
}) {
  const { lists, targetListId, setTargetListId } = useShoppingListOptions(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Nguyên liệu còn thiếu so với tủ lạnh</DialogTitle>
          <DialogDescription>
            {scopeLabel
              ? `Tính cho các món chưa nấu của ${scopeLabel}.`
              : "Xác nhận để hệ thống tự thêm nguyên liệu thiếu vào danh sách mua sắm."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {loading ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              compact
              icon={CheckCircle2}
              title="Đủ nguyên liệu rồi!"
              description={`Tủ lạnh hiện đã có đủ toàn bộ nguyên liệu cho ${scopeLabel ?? "thực đơn này"}.`}
            />
          ) : (
            <>
              <ul className="divide-y divide-border-subtle text-sm">
                {items.map((m) => (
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
              <TargetListPicker
                id="meal-missing-target-list"
                lists={lists}
                value={targetListId}
                onChange={setTargetListId}
              />
            </>
          )}
        </DialogBody>
        <div className="flex justify-end gap-2 pt-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
          {!loading && items.length > 0 && (
            <Button
              onClick={() => onGenerate(targetListId === NEW_LIST_VALUE ? null : targetListId)}
              disabled={generating}
            >
              {generating
                ? "Đang cập nhật..."
                : targetListId === NEW_LIST_VALUE
                  ? "Tạo danh sách mới"
                  : "Thêm vào danh sách đã chọn"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CookPreviewDialog({
  open,
  onOpenChange,
  loading,
  preview,
  cooking,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  preview: CookPreview | null;
  cooking: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[80dvh] max-w-lg flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Xác nhận đã nấu &amp; trừ kho</DialogTitle>
          <DialogDescription>
            {preview
              ? `Món "${preview.recipeTitle}" (${preview.servings} khẩu phần). Hệ thống ưu tiên trừ các lô sắp hết hạn trước (FIFO).`
              : "Đang đối chiếu tồn kho trong tủ lạnh..."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {!loading && preview?.expiredWarnings && preview.expiredWarnings.length > 0 && (
            <Alert variant="danger">
              <AlertTriangle className="size-4 shrink-0" />
              <div className="space-y-1 text-xs">
                <p className="font-semibold">
                  Phát hiện {preview.expiredWarnings.length} lô đã quá hạn (không tự động trừ kho):
                </p>
                <ul className="list-disc pl-4">
                  {preview.expiredWarnings.map((w) => (
                    <li key={w.fridgeItemId}>
                      {w.itemName} ({formatQuantity(w.quantity)} {w.unitLabel}) — quá hạn{" "}
                      {w.daysExpired} ngày ({formatDateVN(w.expiryDate)}). Vui lòng kiểm tra và đánh
                      dấu bỏ đi.
                    </li>
                  ))}
                </ul>
              </div>
            </Alert>
          )}
          {loading ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : !preview || preview.deductions.length === 0 ? (
            <EmptyState
              compact
              icon={UtensilsCrossed}
              title="Không có lô nguyên liệu khớp để trừ"
              description="Bạn vẫn có thể xác nhận đã nấu để cập nhật tiến độ thực đơn."
            />
          ) : (
            <ul className="divide-y divide-border-subtle text-sm">
              {preview.deductions.map((d) => (
                <li key={d.fridgeItemId} className="flex items-center justify-between gap-2 py-2.5">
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
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={onConfirm} disabled={loading || cooking}>
            {cooking ? "Đang cập nhật..." : "Xác nhận đã nấu"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
