"use client";

import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Minus,
  Pencil,
  Plus,
  ShoppingCart,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  NEW_LIST_VALUE,
  TargetListPicker,
  useShoppingListOptions,
} from "@/components/shopping/target-list-picker";
import { Alert } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Textarea } from "@/components/ui/textarea";
import { cn, formatQuantity } from "@/lib/utils";
import {
  ALLERGY_PRESETS,
  CUISINE_PRESETS,
  type IngredientDraft,
  parseRecipeList,
  type RecipeItem,
  type RecipeUnitOption,
  type RecipeUser,
  toggleRecipeToken,
} from "./types";

export interface RecipeMissingItem {
  ingredientId: string | null;
  displayName: string;
  missingQty: number;
  unitId: string;
  unitCode: string;
  unitLabel: string;
}

interface RecipeFridgeCheckData {
  recipeId: string;
  servings: number;
  ingredients: Array<{
    ingredientId: string | null;
    displayName: string;
    requiredQty: number;
    unitId: string;
    unitCode: string;
    unitLabel: string;
    isOptional: boolean;
    inFridgeQty: number;
    inFridgeSummary: string | null;
    missingQty: number;
    isExpiringSoon: boolean;
    status: "enough" | "partial" | "unit_mismatch" | "missing";
  }>;
  missingItems: RecipeMissingItem[];
  expiredWarnings: Array<{
    fridgeItemId: string;
    itemName: string;
    expiryDate: string;
    daysExpired: number;
    quantity: number;
    unitLabel: string;
  }>;
  allergyConflicts: string[];
}

export function RecipeDetailSheet({
  recipe,
  currentUser,
  canManage,
  onClose,
  onToggleFavorite,
  onToggleApproval,
  onEdit,
  onSchedule,
  onBuyMissing,
  onCookNow,
}: {
  recipe: RecipeItem | null;
  currentUser: RecipeUser | null;
  canManage: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleApproval: (recipe: RecipeItem) => void;
  onEdit: (recipe: RecipeItem) => void;
  onSchedule: (recipe: RecipeItem, servings: number) => void;
  onBuyMissing: (recipe: RecipeItem, items: RecipeMissingItem[]) => void;
  onCookNow: (recipe: RecipeItem, servings: number) => void;
}) {
  const [servings, setServings] = useState(2);
  const [checkData, setCheckData] = useState<RecipeFridgeCheckData | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (recipe) {
      setServings(Math.max(1, recipe.servings || 2));
    } else {
      setCheckData(null);
    }
  }, [recipe]);

  useEffect(() => {
    if (!recipe) return;
    const controller = new AbortController();
    setChecking(true);
    fetch(`/api/recipes/${recipe.id}/check-fridge?servings=${servings}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data) setCheckData(json.data);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [recipe, servings]);

  const missingCount = checkData?.missingItems.length ?? 0;

  return (
    <Sheet open={recipe !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="max-w-lg">
        {recipe && (
          <>
            <SheetHeader className="border-b border-border-subtle pr-12">
              <div className="flex flex-wrap items-center gap-2 pb-1">
                <Badge variant={recipe.matchRatio >= 0.7 ? "success" : "default"}>
                  Khớp tủ lạnh: {recipe.matchedCount}/{recipe.ingredients.length}
                </Badge>
                {recipe.isPopular && (
                  <Badge variant="warm" className="gap-1">
                    <Flame className="size-3" /> Phổ biến
                  </Badge>
                )}
                {!recipe.isApproved && <Badge variant="warning">Chờ duyệt</Badge>}
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                  <Clock className="size-3.5" /> {recipe.prepMinutes} phút
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                  <Users className="size-3.5" /> {recipe.servings} người
                </span>
              </div>
              <SheetTitle className="text-xl">{recipe.title}</SheetTitle>
              <SheetDescription>{recipe.description}</SheetDescription>
            </SheetHeader>

            <SheetBody className="space-y-5 py-5">
              {/* Primary Actions */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Button size="sm" onClick={() => onCookNow(recipe, servings)}>
                  <Utensils className="size-3.5" />
                  Nấu ngay
                </Button>
                <Button size="sm" variant="outline" onClick={() => onSchedule(recipe, servings)}>
                  <CalendarPlus className="size-3.5" />
                  Lên thực đơn
                </Button>
                <Button
                  size="sm"
                  variant={missingCount > 0 ? "secondary" : "ghost"}
                  disabled={checking || missingCount === 0}
                  onClick={() => onBuyMissing(recipe, checkData?.missingItems ?? [])}
                >
                  <ShoppingCart className="size-3.5" />
                  {missingCount > 0 ? `Mua thiếu (${missingCount})` : "Đã đủ đồ"}
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={recipe.isFavorite ? "warm" : "outline"}
                  onClick={() => onToggleFavorite(recipe.id)}
                >
                  <Heart className={`size-4 ${recipe.isFavorite ? "fill-current" : ""}`} />
                  {recipe.isFavorite ? "Đã yêu thích" : "Yêu thích"}
                </Button>
                {currentUser?.role === "admin" && (
                  <Button size="sm" variant="outline" onClick={() => onToggleApproval(recipe)}>
                    <CheckCircle2 className="size-4" />
                    {recipe.isApproved ? "Bỏ duyệt" : "Duyệt công thức"}
                  </Button>
                )}
                {canManage && (
                  <Button size="sm" variant="outline" onClick={() => onEdit(recipe)}>
                    <Pencil className="size-4" />
                    Chỉnh sửa
                  </Button>
                )}
              </div>

              {checkData && checkData.allergyConflicts.length > 0 && (
                <Alert variant="danger">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span className="text-xs">
                    <strong>Cảnh báo dị ứng gia đình:</strong> món này có thể chứa{" "}
                    {checkData.allergyConflicts.join(", ")}.
                  </span>
                </Alert>
              )}

              {checkData && checkData.expiredWarnings.length > 0 && (
                <Alert variant="warning">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span className="text-xs">
                    Có {checkData.expiredWarnings.length} lô nguyên liệu liên quan đã quá hạn (
                    {checkData.expiredWarnings.map((w) => w.itemName).join(", ")}) — hệ thống không
                    tính vào tồn kho khả dụng.
                  </span>
                </Alert>
              )}

              {recipe.allergenTags?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold text-muted-foreground">Cảnh báo dị ứng</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {recipe.allergenTags.map((tag) => (
                      <Badge key={tag} variant="warning">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    Nguyên liệu ({recipe.ingredients.length})
                  </h4>
                  <div className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface-sunken/70 px-1 py-0.5 text-xs">
                    <button
                      type="button"
                      aria-label="Giảm khẩu phần"
                      onClick={() => setServings((s) => Math.max(1, s - 1))}
                      className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-card hover:text-foreground"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="min-w-14 text-center font-semibold text-foreground tabular-nums">
                      {servings} phần
                    </span>
                    <button
                      type="button"
                      aria-label="Tăng khẩu phần"
                      onClick={() => setServings((s) => Math.min(20, s + 1))}
                      className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-card hover:text-foreground"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>
                </div>

                <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-sunken/50">
                  {checkData
                    ? checkData.ingredients.map((i) => (
                        <li
                          key={`${i.displayName}-${i.unitLabel}-${i.isOptional ? "opt" : "req"}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-foreground">{i.displayName}</span>
                              {i.isOptional && (
                                <Badge variant="muted" className="px-1.5 py-0 text-[10px]">
                                  Tùy chọn
                                </Badge>
                              )}
                              {i.isExpiringSoon && (
                                <Badge variant="warm" className="px-1.5 py-0 text-[10px]">
                                  Sắp hết hạn
                                </Badge>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              Cần {formatQuantity(i.requiredQty)} {i.unitLabel}
                              {i.inFridgeSummary ? ` · Trong tủ: ${i.inFridgeSummary}` : ""}
                            </p>
                          </div>
                          {i.status === "enough" ? (
                            <Badge variant="success" className="shrink-0 text-[10px]">
                              Đủ
                            </Badge>
                          ) : i.status === "partial" ? (
                            <Badge variant="warning" className="shrink-0 text-[10px] tabular-nums">
                              Thiếu {formatQuantity(i.missingQty)} {i.unitLabel}
                            </Badge>
                          ) : i.status === "unit_mismatch" ? (
                            <Badge variant="warning" className="shrink-0 text-[10px]">
                              Khác đơn vị
                            </Badge>
                          ) : (
                            <Badge variant="muted" className="shrink-0 text-[10px]">
                              Chưa có
                            </Badge>
                          )}
                        </li>
                      ))
                    : recipe.ingredients.map((i) => (
                        <li
                          key={`${i.displayName}-${i.unitLabel}-${i.quantity}`}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                        >
                          <span className="font-medium text-foreground">{i.displayName}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatQuantity(i.quantity)} {i.unitLabel}
                          </span>
                        </li>
                      ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground">Hướng dẫn chế biến</h4>
                <div className="rounded-xl border border-border-subtle bg-card p-4 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                  {recipe.instructions}
                </div>
              </div>
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function RecipeBuyMissingDialog({
  open,
  onOpenChange,
  recipeTitle,
  items,
  submitting,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipeTitle: string;
  items: RecipeMissingItem[];
  submitting: boolean;
  onConfirm: (targetListId: string | null) => void;
}) {
  const { lists, targetListId, setTargetListId } = useShoppingListOptions(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Mua nguyên liệu thiếu</DialogTitle>
          <DialogDescription>
            Thêm {items.length} nguyên liệu thiếu cho món &ldquo;{recipeTitle}&rdquo; vào danh sách
            mua sắm.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <ul className="divide-y divide-border-subtle text-sm">
            {items.map((m) => (
              <li
                key={`${m.displayName}-${m.unitCode}`}
                className="flex items-center justify-between gap-2 py-2"
              >
                <span className="font-medium text-foreground">{m.displayName}</span>
                <Badge variant="warning" className="tabular-nums">
                  {formatQuantity(m.missingQty)} {m.unitLabel}
                </Badge>
              </li>
            ))}
          </ul>
          <TargetListPicker
            id="recipe-missing-target-list"
            lists={lists}
            value={targetListId}
            onChange={setTargetListId}
          />
        </DialogBody>
        <div className="flex justify-end gap-2 pt-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button
            disabled={submitting || items.length === 0}
            onClick={() => onConfirm(targetListId === NEW_LIST_VALUE ? null : targetListId)}
          >
            {submitting
              ? "Đang thêm..."
              : targetListId === NEW_LIST_VALUE
                ? "Tạo danh sách mới"
                : "Thêm vào danh sách đã chọn"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RecipeFormDialog({
  idPrefix,
  open,
  onOpenChange,
  title: dialogTitle,
  description: dialogDescription,
  submitLabel,
  submittingLabel,
  submitting,
  onSubmit,
  name,
  setName,
  desc,
  setDesc,
  instructions,
  setInstructions,
  prepMinutes,
  setPrepMinutes,
  servings,
  setServings,
  cuisineInput,
  setCuisineInput,
  allergenInput,
  setAllergenInput,
  ingDrafts,
  setIngDrafts,
  units,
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
  name: string;
  setName: (v: string) => void;
  desc: string;
  setDesc: (v: string) => void;
  instructions: string;
  setInstructions: (v: string) => void;
  prepMinutes: string;
  setPrepMinutes: (v: string) => void;
  servings: string;
  setServings: (v: string) => void;
  cuisineInput: string;
  setCuisineInput: React.Dispatch<React.SetStateAction<string>>;
  allergenInput: string;
  setAllergenInput: React.Dispatch<React.SetStateAction<string>>;
  ingDrafts: IngredientDraft[];
  setIngDrafts: React.Dispatch<React.SetStateAction<IngredientDraft[]>>;
  units: RecipeUnitOption[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor={`${idPrefix}-title`}>Tên món ăn</Label>
              <Input
                id={`${idPrefix}-title`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Vd: Canh chua cá lóc"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${idPrefix}-desc`}>Mô tả ngắn</Label>
              <Input
                id={`${idPrefix}-desc`}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                required
                placeholder="Món canh chua thanh mát cho bữa cơm gia đình..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-prep`}>Thời gian nấu (phút)</Label>
                <Input
                  id={`${idPrefix}-prep`}
                  type="number"
                  min={5}
                  max={480}
                  value={prepMinutes}
                  onChange={(e) => setPrepMinutes(e.target.value)}
                  required
                />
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
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Nguyên liệu</Label>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setIngDrafts((prev) => [
                      ...prev,
                      {
                        id: crypto.randomUUID(),
                        displayName: "",
                        quantity: "1",
                        unitId: units[0]?.id ?? "",
                      },
                    ])
                  }
                >
                  <Plus className="size-3.5" /> Thêm dòng
                </Button>
              </div>
              {ingDrafts.map((draft, idx) => (
                <div key={draft.id} className="grid grid-cols-12 items-center gap-1.5">
                  <Input
                    className="col-span-5"
                    placeholder="Tên nguyên liệu"
                    aria-label={`Tên nguyên liệu ${idx + 1}`}
                    value={draft.displayName}
                    required
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngDrafts((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, displayName: val } : d))
                      );
                    }}
                  />
                  <Input
                    className="col-span-3"
                    type="number"
                    step="any"
                    min="0.01"
                    aria-label={`Số lượng nguyên liệu ${idx + 1}`}
                    value={draft.quantity}
                    required
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngDrafts((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, quantity: val } : d))
                      );
                    }}
                  />
                  <Select
                    value={draft.unitId}
                    items={units.map((u) => ({ value: u.id, label: u.label }))}
                    onValueChange={(val) => {
                      if (!val) return;
                      setIngDrafts((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, unitId: val } : d))
                      );
                    }}
                  >
                    <SelectTrigger
                      className="col-span-3"
                      aria-label={`Đơn vị nguyên liệu ${idx + 1}`}
                    >
                      <SelectValue placeholder="Đơn vị" />
                    </SelectTrigger>
                    <SelectContent>
                      {units.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="col-span-1"
                    disabled={ingDrafts.length <= 1}
                    aria-label="Xóa dòng nguyên liệu"
                    onClick={() => setIngDrafts((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-cuisines`}>Phong cách / chế độ ăn (tùy chọn)</Label>
              <Input
                id={`${idPrefix}-cuisines`}
                value={cuisineInput}
                onChange={(e) => setCuisineInput(e.target.value)}
                placeholder="Việt Nam, Eat Clean, Chay..."
              />
              <div className="flex flex-wrap gap-1.5">
                {CUISINE_PRESETS.map((preset) => {
                  const active = parseRecipeList(cuisineInput).some(
                    (t) => t.toLowerCase() === preset.toLowerCase()
                  );
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCuisineInput((prev) => toggleRecipeToken(prev, preset))}
                      className={cn(
                        "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                        active
                          ? "border-primary/30 bg-secondary text-secondary-foreground"
                          : "border-border-subtle bg-surface-sunken/70 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-allergens`}>
                Nhãn dị ứng (tùy chọn, cách nhau dấu phẩy)
              </Label>
              <Input
                id={`${idPrefix}-allergens`}
                value={allergenInput}
                onChange={(e) => setAllergenInput(e.target.value)}
                placeholder="tôm, hải sản, đậu phộng..."
              />
              <div className="flex flex-wrap gap-1.5">
                {ALLERGY_PRESETS.map((preset) => {
                  const active = parseRecipeList(allergenInput).some(
                    (t) => t.toLowerCase() === preset.toLowerCase()
                  );
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAllergenInput((prev) => toggleRecipeToken(prev, preset))}
                      className={cn(
                        "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize transition-colors",
                        active
                          ? "border-destructive/30 bg-destructive-subtle text-destructive"
                          : "border-border-subtle bg-surface-sunken/70 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`${idPrefix}-instructions`}>Hướng dẫn chế biến</Label>
              <Textarea
                id={`${idPrefix}-instructions`}
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                required
                placeholder="1. Sơ chế nguyên liệu...&#10;2. Nấu chín và nêm gia vị..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? submittingLabel : submitLabel}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteRecipeDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: RecipeItem | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Xóa công thức nấu ăn?</AlertDialogTitle>
          <AlertDialogDescription>
            Bạn chắc chắn muốn xóa &ldquo;{target?.title}&rdquo;? Thao tác này không thể hoàn tác.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Hủy</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Xóa công thức</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
