"use client";

import { Lock, Share2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { cn, formatQuantity } from "@/lib/utils";
import type {
  MoveDraft,
  ShoppingCategory,
  ShoppingItem,
  ShoppingListSummary,
  ShoppingUnit,
} from "./types";

export function CreateShoppingListDialog({
  open,
  onOpenChange,
  title,
  setTitle,
  period,
  setPeriod,
  targetDate,
  setTargetDate,
  isShared,
  setIsShared,
  creating,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  setTitle: (v: string) => void;
  period: "daily" | "weekly";
  setPeriod: (v: "daily" | "weekly") => void;
  targetDate: string;
  setTargetDate: (v: string) => void;
  isShared: boolean;
  setIsShared: (v: boolean) => void;
  creating: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Tạo danh sách mua sắm</DialogTitle>
          <DialogDescription>
            Đặt tên, chọn chu kỳ và ngày dự kiến đi chợ cho gia đình.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="create-list-title">Tên danh sách</Label>
              <Input
                id="create-list-title"
                placeholder="Vd: Đi chợ cuối tuần, Đồ ăn sáng..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={2}
                maxLength={140}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="create-list-period">Chu kỳ</Label>
                <Select
                  value={period}
                  items={{ daily: "Theo ngày", weekly: "Theo tuần" }}
                  onValueChange={(val) => {
                    if (val) setPeriod(val as "daily" | "weekly");
                  }}
                >
                  <SelectTrigger id="create-list-period">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Theo ngày</SelectItem>
                    <SelectItem value="weekly">Theo tuần</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-list-date">Ngày dự kiến</Label>
                <Input
                  id="create-list-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Quyền xem danh sách</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsShared(true)}
                  aria-pressed={isShared}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors",
                    isShared
                      ? "border-primary/35 bg-secondary text-secondary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-surface-sunken"
                  )}
                >
                  <Share2 className="size-3.5 shrink-0" />
                  <span>Chia sẻ cả nhà</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsShared(false)}
                  aria-pressed={!isShared}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors",
                    !isShared
                      ? "border-primary/35 bg-secondary text-secondary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-surface-sunken"
                  )}
                >
                  <Lock className="size-3.5 shrink-0" />
                  <span>Chỉ mình tôi</span>
                </button>
              </div>
            </div>
          </DialogBody>

          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? "Đang tạo..." : "Tạo danh sách"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MoveToFridgeDialog({
  open,
  onOpenChange,
  moveDrafts,
  setMoveDrafts,
  moving,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moveDrafts: MoveDraft[];
  setMoveDrafts: React.Dispatch<React.SetStateAction<MoveDraft[]>>;
  moving: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[84dvh] max-w-xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Chuyển thực phẩm vào tủ lạnh</DialogTitle>
          <DialogDescription>
            Kiểm tra số lượng, hạn sử dụng và vị trí ngăn tủ trước khi nhập kho.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-2.5">
            {moveDrafts.map((draft, idx) => (
              <div
                key={draft.itemId}
                className="grid grid-cols-1 items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/55 p-3 sm:grid-cols-[minmax(0,1fr)_148px_124px]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{draft.itemName}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatQuantity(draft.quantity)} {draft.unitLabel}
                  </p>
                </div>
                <Input
                  type="date"
                  aria-label={`Hạn sử dụng cho ${draft.itemName}`}
                  value={draft.expiryDate}
                  required
                  onChange={(e) => {
                    const val = e.target.value;
                    setMoveDrafts((prev) =>
                      prev.map((d, i) => (i === idx ? { ...d, expiryDate: val } : d))
                    );
                  }}
                />
                <Select
                  value={draft.storageLocation}
                  items={{
                    cooler: "Ngăn mát",
                    freezer: "Ngăn đông",
                    pantry: "Kệ khô",
                  }}
                  onValueChange={(val) => {
                    if (!val) return;
                    const loc = val as "cooler" | "freezer" | "pantry";
                    setMoveDrafts((prev) =>
                      prev.map((d, i) => (i === idx ? { ...d, storageLocation: loc } : d))
                    );
                  }}
                >
                  <SelectTrigger aria-label={`Vị trí lưu trữ cho ${draft.itemName}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cooler">Ngăn mát</SelectItem>
                    <SelectItem value="freezer">Ngăn đông</SelectItem>
                    <SelectItem value="pantry">Kệ khô</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ))}
          </DialogBody>
          <DialogFooter className="shrink-0 border-t border-border-subtle pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={moving || moveDrafts.length === 0}>
              {moving ? "Đang nhập kho..." : `Xác nhận nhập kho (${moveDrafts.length})`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditShoppingListDialog({
  target,
  onClose,
  title,
  setTitle,
  period,
  setPeriod,
  saving,
  onSubmit,
}: {
  target: ShoppingListSummary | null;
  onClose: () => void;
  title: string;
  setTitle: (v: string) => void;
  period: "daily" | "weekly";
  setPeriod: (v: "daily" | "weekly") => void;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Sửa danh sách mua sắm</DialogTitle>
          <DialogDescription>Cập nhật tên hoặc chu kỳ mua sắm.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="edit-list-title">Tên danh sách</Label>
              <Input
                id="edit-list-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={2}
                maxLength={140}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-list-period">Chu kỳ</Label>
              <Select
                value={period}
                items={{ daily: "Theo ngày", weekly: "Theo tuần" }}
                onValueChange={(val) => {
                  if (val) setPeriod(val as "daily" | "weekly");
                }}
              >
                <SelectTrigger id="edit-list-period">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Theo ngày</SelectItem>
                  <SelectItem value="weekly">Theo tuần</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </DialogBody>
          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditShoppingItemDialog({
  target,
  onClose,
  name,
  setName,
  qty,
  setQty,
  unitId,
  setUnitId,
  categoryId,
  setCategoryId,
  note,
  setNote,
  categories,
  units,
  saving,
  onSubmit,
}: {
  target: ShoppingItem | null;
  onClose: () => void;
  name: string;
  setName: (v: string) => void;
  qty: string;
  setQty: (v: string) => void;
  unitId: string;
  setUnitId: (v: string) => void;
  categoryId: string;
  setCategoryId: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  categories: ShoppingCategory[];
  units: ShoppingUnit[];
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Sửa mặt hàng</DialogTitle>
          <DialogDescription>
            Chỉnh sửa tên, số lượng, đơn vị, danh mục hoặc ghi chú khi đi chợ.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="edit-item-name">Tên thực phẩm</Label>
              <Input
                id="edit-item-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-qty">Số lượng</Label>
                <Input
                  id="edit-item-qty"
                  type="number"
                  step="any"
                  min="0.01"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-unit">Đơn vị</Label>
                <Select
                  value={unitId}
                  items={units.map((u) => ({ value: u.id, label: u.label }))}
                  onValueChange={(val) => {
                    if (val) setUnitId(val);
                  }}
                >
                  <SelectTrigger id="edit-item-unit">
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
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-item-category">Danh mục</Label>
              <Select
                value={categoryId}
                items={categories.map((c) => ({ value: c.id, label: c.name }))}
                onValueChange={(val) => {
                  if (val) setCategoryId(val);
                }}
              >
                <SelectTrigger id="edit-item-category">
                  <SelectValue placeholder="Danh mục" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-item-note">Ghi chú (tùy chọn)</Label>
              <Input
                id="edit-item-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Vd: Chọn quả chín vừa, ít mỡ..."
              />
            </div>
          </DialogBody>
          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteShoppingListDialog({
  target,
  deleting,
  onClose,
  onConfirm,
}: {
  target: ShoppingListSummary | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={target !== null} onOpenChange={(open) => !open && !deleting && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Xóa danh sách mua sắm?</AlertDialogTitle>
          <AlertDialogDescription>
            Bạn chắc chắn muốn xóa &ldquo;{target?.title}&rdquo; và toàn bộ mặt hàng bên trong?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Hủy</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={deleting}>
            {deleting ? "Đang xóa..." : "Xóa danh sách"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
