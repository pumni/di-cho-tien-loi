"use client";

import { CheckCircle2, Clock, Flame, Heart, Pencil, Plus, Users, X } from "lucide-react";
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
  type IngredientDraft,
  parseRecipeList,
  type RecipeItem,
  type RecipeUnitOption,
  type RecipeUser,
  toggleRecipeToken,
} from "./types";

export function RecipeDetailSheet({
  recipe,
  currentUser,
  canManage,
  onClose,
  onToggleFavorite,
  onToggleApproval,
  onEdit,
}: {
  recipe: RecipeItem | null;
  currentUser: RecipeUser | null;
  canManage: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleApproval: (recipe: RecipeItem) => void;
  onEdit: (recipe: RecipeItem) => void;
}) {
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
                <h4 className="text-xs font-semibold text-muted-foreground">
                  Nguyên liệu ({recipe.ingredients.length})
                </h4>
                <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-sunken/50">
                  {recipe.ingredients.map((i) => (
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
