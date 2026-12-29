"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Trash2, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input, Select } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { addDaysISO, formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";

interface FridgeItem {
  id: string;
  itemName: string;
  categoryName: string;
  storageTip: string;
  quantity: string;
  unitCode: string;
  unitLabel: string;
  storageLocation: string;
  expiryDate: string;
  daysLeft: number;
  expiryState: "expired" | "expiring" | "fresh";
}
interface Category {
  id: string;
  name: string;
}
interface Unit {
  id: string;
  code: string;
  label: string;
}

const locationLabel: Record<string, string> = {
  cooler: "Ngăn mát",
  freezer: "Ngăn đông",
  pantry: "Kệ khô",
};

export default function FridgePage() {
  const [items, setItems] = useState<FridgeItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [q, setQ] = useState("");
  const [expiryFilter, setExpiryFilter] = useState("all");
  const [message, setMessage] = useState<string | null>(null);

  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [categoryId, setCategoryId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [storageLocation, setStorageLocation] = useState("cooler");
  const [expiryDate, setExpiryDate] = useState(addDaysISO(formatDateISO(new Date()), 5));

  // Base UI Dialog states (thay thế window.prompt / window.confirm)
  const [consumeTarget, setConsumeTarget] = useState<FridgeItem | null>(null);
  const [consumeQty, setConsumeQty] = useState("1");
  const [wasteTarget, setWasteTarget] = useState<FridgeItem | null>(null);
  const [wasteReason, setWasteReason] = useState("Hết hạn sử dụng");

  const loadCatalog = useCallback(async () => {
    const res = await fetch("/api/catalog");
    if (!res.ok) return;
    const json = await res.json();
    setCategories(json.data.categories);
    setUnits(json.data.units);
    if (json.data.categories.length > 0 && !categoryId) setCategoryId(json.data.categories[0].id);
    if (json.data.units.length > 0 && !unitId) setUnitId(json.data.units[0].id);
  }, [categoryId, unitId]);

  const loadItems = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (expiryFilter !== "all") params.set("expiryState", expiryFilter);
    const res = await fetch(`/api/fridge?${params.toString()}`);
    if (!res.ok) return;
    const json = await res.json();
    setItems(json.data);
  }, [q, expiryFilter]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch("/api/fridge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemName,
        quantity: Number(quantity),
        categoryId,
        unitId,
        storageLocation,
        expiryDate,
      }),
    });
    if (res.ok) {
      setItemName("");
      setQuantity("1");
      setMessage("Đã thêm thực phẩm vào tủ lạnh.");
      await loadItems();
    }
  }

  function openConsumeDialog(item: FridgeItem) {
    setConsumeTarget(item);
    setConsumeQty(formatQuantity(Math.min(1, Number(item.quantity))));
  }

  async function confirmConsume(e: React.FormEvent) {
    e.preventDefault();
    if (!consumeTarget) return;
    const res = await fetch(`/api/fridge/${consumeTarget.id}/consume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quantity: Number(consumeQty),
        unitCode: consumeTarget.unitCode,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMessage(`Đã trừ tồn kho cho "${consumeTarget.itemName}".`);
      setConsumeTarget(null);
      await loadItems();
    } else {
      setMessage(json?.error?.message ?? "Không thể cập nhật tồn kho.");
    }
  }

  async function confirmWaste(e: React.FormEvent) {
    e.preventDefault();
    if (!wasteTarget) return;
    const res = await fetch(`/api/fridge/${wasteTarget.id}/waste`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: wasteReason || "Hết hạn sử dụng" }),
    });
    if (res.ok) {
      setMessage(`Đã ghi nhận "${wasteTarget.itemName}" vào lịch sử lãng phí.`);
      setWasteTarget(null);
      await loadItems();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tủ lạnh & Tồn kho</h1>
        <p className="text-sm text-muted-foreground">
          Theo dõi hạn sử dụng, cảnh báo trước 3 ngày và gợi ý bảo quản tối ưu theo nhóm thực phẩm.
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Thêm thực phẩm mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <Input
              className="sm:col-span-2"
              placeholder="Tên thực phẩm..."
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              required
            />
            <div className="flex gap-1.5">
              <Input
                type="number"
                step="any"
                min="0.01"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
              <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </Select>
            </div>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              value={storageLocation}
              onChange={(e) => setStorageLocation(e.target.value)}
            >
              <option value="cooler">Ngăn mát</option>
              <option value="freezer">Ngăn đông</option>
              <option value="pantry">Kệ khô</option>
            </Select>
            <div className="flex gap-1.5">
              <Input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                required
              />
              <Button type="submit" aria-label="Thêm thực phẩm">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            className="pl-9"
            placeholder="Tìm thực phẩm theo tên..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select
          className="sm:w-52"
          value={expiryFilter}
          onChange={(e) => setExpiryFilter(e.target.value)}
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="expiring">Sắp hết hạn (≤ 3 ngày)</option>
          <option value="expired">Đã hết hạn</option>
          <option value="fresh">Còn hạn tốt</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm">{item.itemName}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.categoryName} · {locationLabel[item.storageLocation] ?? item.storageLocation}
                  </p>
                </div>
                <Badge
                  variant={
                    item.expiryState === "expired"
                      ? "danger"
                      : item.expiryState === "expiring"
                        ? "warning"
                        : "success"
                  }
                >
                  {item.daysLeft < 0
                    ? `Quá hạn ${Math.abs(item.daysLeft)}n`
                    : item.daysLeft === 0
                      ? "Hôm nay"
                      : `Còn ${item.daysLeft}n`}
                </Badge>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">
                  Còn lại: {formatQuantity(item.quantity)} {item.unitLabel}
                </span>
                <span className="text-muted-foreground">
                  HSD: {formatDateVN(item.expiryDate)}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground bg-muted rounded-md px-2.5 py-1.5">
                💡 {item.storageTip}
              </p>
              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="secondary" onClick={() => openConsumeDialog(item)}>
                  <Utensils className="h-3.5 w-3.5" />
                  Đã dùng
                </Button>
                <Button size="sm" variant="outline" onClick={() => setWasteTarget(item)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Bỏ đi
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Base UI Dialog: Ghi nhận đã sử dụng */}
      <Dialog
        open={consumeTarget !== null}
        onOpenChange={(open) => !open && setConsumeTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ghi nhận đã sử dụng</DialogTitle>
            <DialogDescription>
              {consumeTarget
                ? `Tối đa ${formatQuantity(consumeTarget.quantity)} ${consumeTarget.unitLabel} "${consumeTarget.itemName}".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={confirmConsume} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">
                Số lượng sử dụng ({consumeTarget?.unitLabel})
              </label>
              <Input
                type="number"
                step="any"
                min="0.01"
                required
                value={consumeQty}
                onChange={(e) => setConsumeQty(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConsumeTarget(null)}>
                Hủy
              </Button>
              <Button type="submit">Xác nhận trừ kho</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Base UI Dialog: Đánh dấu lãng phí */}
      <Dialog
        open={wasteTarget !== null}
        onOpenChange={(open) => !open && setWasteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Đánh dấu thực phẩm lãng phí</DialogTitle>
            <DialogDescription>
              {wasteTarget
                ? `Chuyển "${wasteTarget.itemName}" vào lịch sử thực phẩm bị hủy/hết hạn.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={confirmWaste} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Lý do</label>
              <Input
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value)}
                placeholder="Hết hạn sử dụng, hỏng..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setWasteTarget(null)}>
                Hủy
              </Button>
              <Button type="submit" variant="destructive">
                Xác nhận bỏ đi
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
