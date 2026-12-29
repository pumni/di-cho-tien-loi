"use client";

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
import type { MoveDraft, ShoppingItem, ShoppingListSummary } from "./types";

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
      <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Chuyển thực phẩm vào tủ lạnh</DialogTitle>
          <DialogDescription>
            Kiểm tra nhanh ngày hết hạn và vị trí lưu trữ trước khi nhập kho.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-3">
            {moveDrafts.map((draft, idx) => (
              <div
                key={draft.itemId}
                className="grid grid-cols-1 items-center gap-2 rounded-xl border border-border-subtle bg-surface-sunken/70 p-2.5 sm:grid-cols-3"
              >
                <span className="truncate px-1 text-sm font-semibold">{draft.itemName}</span>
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
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={moving}>
                {moving ? "Đang nhập kho..." : "Xác nhận nhập kho"}
              </Button>
            </div>
          </form>
        </DialogBody>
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
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="edit-list-title">Tên danh sách</Label>
              <Input
                id="edit-list-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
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
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </div>
          </form>
        </DialogBody>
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
  note,
  setNote,
  saving,
  onSubmit,
}: {
  target: ShoppingItem | null;
  onClose: () => void;
  name: string;
  setName: (v: string) => void;
  qty: string;
  setQty: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Sửa mặt hàng</DialogTitle>
          <DialogDescription>Chỉnh sửa tên, số lượng hoặc ghi chú khi đi chợ.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="edit-item-name">Tên thực phẩm</Label>
              <Input
                id="edit-item-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-item-qty">Số lượng ({target?.unitLabel ?? ""})</Label>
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
              <Label htmlFor="edit-item-note">Ghi chú (tùy chọn)</Label>
              <Input
                id="edit-item-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Vd: Chọn quả chín vừa, ít mỡ..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteShoppingListDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: ShoppingListSummary | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Xóa danh sách mua sắm?</AlertDialogTitle>
          <AlertDialogDescription>
            Bạn chắc chắn muốn xóa &ldquo;{target?.title}&rdquo; và toàn bộ mặt hàng bên trong?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Hủy</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Xóa danh sách</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
