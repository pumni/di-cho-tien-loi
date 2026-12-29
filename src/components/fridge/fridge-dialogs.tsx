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
import { formatQuantity } from "@/lib/utils";
import {
  type FridgeCatalogIngredient,
  type FridgeCategory,
  type FridgeItem,
  type FridgeUnit,
  fridgeLocationLabel,
  getCompatibleFridgeUnits,
} from "./types";

export function FridgeTipDialog({
  target,
  onClose,
}: {
  target: FridgeItem | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Mẹo bảo quản · {target?.itemName}</DialogTitle>
          <DialogDescription>
            {target
              ? `${target.categoryName} · ${
                  fridgeLocationLabel[target.storageLocation] ?? target.storageLocation
                }`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <p className="text-sm leading-relaxed text-foreground">{target?.storageTip}</p>
          <div className="flex justify-end">
            <Button variant="outline" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function FridgeAddDialog({
  open,
  onOpenChange,
  onSubmit,
  adding,
  itemName,
  setItemName,
  quantity,
  setQuantity,
  unitId,
  setUnitId,
  categoryId,
  setCategoryId,
  storageLocation,
  setStorageLocation,
  expiryDate,
  setExpiryDate,
  categories,
  units,
  catalogIngredients = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
  adding: boolean;
  itemName: string;
  setItemName: (v: string) => void;
  quantity: string;
  setQuantity: (v: string) => void;
  unitId: string;
  setUnitId: (v: string) => void;
  categoryId: string;
  setCategoryId: (v: string) => void;
  storageLocation: string;
  setStorageLocation: (v: string) => void;
  expiryDate: string;
  setExpiryDate: (v: string) => void;
  categories: FridgeCategory[];
  units: FridgeUnit[];
  catalogIngredients?: FridgeCatalogIngredient[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Thêm thực phẩm vào tủ lạnh</DialogTitle>
          <DialogDescription>
            Nhập thông tin lô thực phẩm để hệ thống tự động theo dõi hạn sử dụng.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="fridge-add-name">Tên thực phẩm</Label>
              <Input
                id="fridge-add-name"
                list="fridge-catalog-options"
                placeholder="Vd: Thịt bò thăn, Cà chua bi..."
                value={itemName}
                onChange={(e) => {
                  const val = e.target.value;
                  setItemName(val);
                  const matched = catalogIngredients.find(
                    (ing) => ing.name.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matched) {
                    setCategoryId(matched.categoryId);
                    setUnitId(matched.defaultUnitId);
                  }
                }}
                required
              />
              {catalogIngredients.length > 0 && (
                <datalist id="fridge-catalog-options">
                  {catalogIngredients.map((ing) => (
                    <option key={ing.id} value={ing.name} />
                  ))}
                </datalist>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="fridge-add-qty">Số lượng</Label>
                <Input
                  id="fridge-add-qty"
                  type="number"
                  step="any"
                  min="0.01"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fridge-add-unit">Đơn vị</Label>
                <Select
                  value={unitId}
                  items={units.map((u) => ({ value: u.id, label: u.label }))}
                  onValueChange={(val) => {
                    if (val) setUnitId(val);
                  }}
                >
                  <SelectTrigger id="fridge-add-unit">
                    <SelectValue placeholder="Chọn đơn vị" />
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fridge-add-cat">Danh mục</Label>
                <Select
                  value={categoryId}
                  items={categories.map((c) => ({ value: c.id, label: c.name }))}
                  onValueChange={(val) => {
                    if (val) setCategoryId(val);
                  }}
                >
                  <SelectTrigger id="fridge-add-cat">
                    <SelectValue placeholder="Chọn danh mục" />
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
                <Label htmlFor="fridge-add-loc">Vị trí bảo quản</Label>
                <Select
                  value={storageLocation}
                  items={{
                    cooler: "Ngăn mát",
                    freezer: "Ngăn đông",
                    pantry: "Kệ khô",
                  }}
                  onValueChange={(val) => {
                    if (val) setStorageLocation(val);
                  }}
                >
                  <SelectTrigger id="fridge-add-loc">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cooler">Ngăn mát</SelectItem>
                    <SelectItem value="freezer">Ngăn đông</SelectItem>
                    <SelectItem value="pantry">Kệ khô</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fridge-add-expiry">Hạn sử dụng</Label>
              <Input
                id="fridge-add-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={adding}>
                {adding ? "Đang thêm..." : "Thêm vào tủ lạnh"}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function FridgeConsumeDialog({
  target,
  onClose,
  onSubmit,
  consuming,
  consumeQty,
  setConsumeQty,
  consumeUnitCode,
  setConsumeUnitCode,
  units,
}: {
  target: FridgeItem | null;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  consuming: boolean;
  consumeQty: string;
  setConsumeQty: (v: string) => void;
  consumeUnitCode: string;
  setConsumeUnitCode: (v: string) => void;
  units: FridgeUnit[];
}) {
  const compatible = target ? getCompatibleFridgeUnits(target.unitCode, units) : [];

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Ghi nhận đã sử dụng</DialogTitle>
          <DialogDescription>
            {target
              ? `Tối đa ${formatQuantity(target.quantity)} ${target.unitLabel} "${target.itemName}".`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="consume-qty">Số lượng sử dụng</Label>
                <Input
                  id="consume-qty"
                  type="number"
                  step="any"
                  min="0.001"
                  required
                  value={consumeQty}
                  onChange={(e) => setConsumeQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="consume-unit">Đơn vị</Label>
                <Select
                  value={consumeUnitCode}
                  items={compatible.map((u) => ({ value: u.code, label: u.label }))}
                  onValueChange={(val) => {
                    if (val) setConsumeUnitCode(val);
                  }}
                >
                  <SelectTrigger id="consume-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {compatible.map((u) => (
                      <SelectItem key={u.code} value={u.code}>
                        {u.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Hủy
              </Button>
              <Button type="submit" disabled={consuming}>
                {consuming ? "Đang cập nhật..." : "Xác nhận trừ kho"}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function FridgeWasteDialog({
  target,
  onClose,
  onSubmit,
  wasting,
  wasteReason,
  setWasteReason,
}: {
  target: FridgeItem | null;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  wasting: boolean;
  wasteReason: string;
  setWasteReason: (v: string) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Đánh dấu thực phẩm lãng phí</DialogTitle>
          <DialogDescription>
            {target ? `Chuyển "${target.itemName}" vào lịch sử thực phẩm bị hủy/hết hạn.` : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="waste-reason">Lý do</Label>
              <Input
                id="waste-reason"
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value)}
                placeholder="Hết hạn sử dụng, hỏng..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Hủy
              </Button>
              <Button type="submit" variant="destructive" disabled={wasting}>
                {wasting ? "Đang lưu..." : "Xác nhận bỏ đi"}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function FridgeEditDialog({
  target,
  onClose,
  onSubmit,
  saving,
  editName,
  setEditName,
  editQty,
  setEditQty,
  editLocation,
  setEditLocation,
  editExpiry,
  setEditExpiry,
}: {
  target: FridgeItem | null;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  saving: boolean;
  editName: string;
  setEditName: (v: string) => void;
  editQty: string;
  setEditQty: (v: string) => void;
  editLocation: string;
  setEditLocation: (v: string) => void;
  editExpiry: string;
  setEditExpiry: (v: string) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Chỉnh sửa lô thực phẩm</DialogTitle>
          <DialogDescription>
            Cập nhật tên, số lượng (tự ghi lịch sử điều chỉnh), ngăn lưu trữ hoặc hạn dùng.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="edit-fridge-name">Tên thực phẩm</Label>
              <Input
                id="edit-fridge-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-fridge-qty">Số lượng ({target?.unitLabel})</Label>
                <Input
                  id="edit-fridge-qty"
                  type="number"
                  step="any"
                  min="0"
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-fridge-loc">Ngăn lưu trữ</Label>
                <Select
                  value={editLocation}
                  items={{
                    cooler: "Ngăn mát",
                    freezer: "Ngăn đông",
                    pantry: "Kệ khô",
                  }}
                  onValueChange={(val) => {
                    if (val) setEditLocation(val);
                  }}
                >
                  <SelectTrigger id="edit-fridge-loc">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cooler">Ngăn mát</SelectItem>
                    <SelectItem value="freezer">Ngăn đông</SelectItem>
                    <SelectItem value="pantry">Kệ khô</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-fridge-expiry">Hạn sử dụng</Label>
              <Input
                id="edit-fridge-expiry"
                type="date"
                value={editExpiry}
                onChange={(e) => setEditExpiry(e.target.value)}
                required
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

export function FridgeDeleteDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: FridgeItem | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Xóa bản ghi nhập nhầm?</AlertDialogTitle>
          <AlertDialogDescription>
            Bản ghi &ldquo;{target?.itemName}&rdquo; sẽ bị xóa khỏi tủ lạnh (không tính vào lãng
            phí). Nếu thực phẩm bị hỏng/hết hạn, hãy dùng nút đánh dấu lãng phí.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Hủy</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Xóa bản ghi</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
