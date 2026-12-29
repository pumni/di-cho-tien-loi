"use client";

import { Info, Plus, Refrigerator, Search, Trash2, Utensils } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { addDaysISO, cn, formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";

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
  const [locationFilter, setLocationFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [initializedFromUrl, setInitializedFromUrl] = useState(false);

  // Add dialog states
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [categoryId, setCategoryId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [storageLocation, setStorageLocation] = useState("cooler");
  const [expiryDate, setExpiryDate] = useState(addDaysISO(formatDateISO(new Date()), 5));

  // Action dialogs
  const [consumeTarget, setConsumeTarget] = useState<FridgeItem | null>(null);
  const [consumeQty, setConsumeQty] = useState("1");
  const [consuming, setConsuming] = useState(false);
  const [wasteTarget, setWasteTarget] = useState<FridgeItem | null>(null);
  const [wasteReason, setWasteReason] = useState("Hết hạn sử dụng");
  const [wasting, setWasting] = useState(false);

  // Tip detail dialog
  const [tipTarget, setTipTarget] = useState<FridgeItem | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const exp = params.get("expiryState");
    const loc = params.get("location");
    if (exp && ["all", "expiring", "expired", "fresh"].includes(exp)) {
      setExpiryFilter(exp);
    }
    if (loc && ["all", "cooler", "freezer", "pantry"].includes(loc)) {
      setLocationFilter(loc);
    }
    setInitializedFromUrl(true);
  }, []);

  const loadCatalog = useCallback(async () => {
    const res = await fetch("/api/catalog");
    if (!res.ok) return;
    const json = await res.json();
    setCategories(json.data.categories);
    setUnits(json.data.units);
    if (json.data.categories.length > 0 && !categoryId) {
      setCategoryId(json.data.categories[0].id);
    }
    if (json.data.units.length > 0 && !unitId) {
      setUnitId(json.data.units[0].id);
    }
  }, [categoryId, unitId]);

  const loadItems = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (expiryFilter !== "all") params.set("expiryState", expiryFilter);
      const res = await fetch(`/api/fridge?${params.toString()}`);
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [q, expiryFilter]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (!initializedFromUrl) return;
    loadItems();
  }, [initializedFromUrl, loadItems]);

  const visibleItems = useMemo(() => {
    if (locationFilter === "all") return items;
    return items.filter((i) => i.storageLocation === locationFilter);
  }, [items, locationFilter]);

  const stats = useMemo(() => {
    return {
      total: items.length,
      cooler: items.filter((i) => i.storageLocation === "cooler").length,
      freezer: items.filter((i) => i.storageLocation === "freezer").length,
      pantry: items.filter((i) => i.storageLocation === "pantry").length,
    };
  }, [items]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    try {
      const res = await fetch("/api/fridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: itemName.trim(),
          quantity: Number(quantity),
          categoryId,
          unitId,
          storageLocation,
          expiryDate,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã thêm vào tủ lạnh", `${itemName.trim()} đã được nhập kho.`);
        setItemName("");
        setQuantity("1");
        setAddOpen(false);
        await loadItems();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm thực phẩm.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setAdding(false);
    }
  }

  function openConsumeDialog(item: FridgeItem) {
    setConsumeTarget(item);
    setConsumeQty(formatQuantity(Math.min(1, Number(item.quantity))));
  }

  async function confirmConsume(e: React.FormEvent) {
    e.preventDefault();
    if (!consumeTarget) return;
    setConsuming(true);
    try {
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
        toast.success(`Đã trừ tồn kho cho "${consumeTarget.itemName}".`);
        setConsumeTarget(null);
        await loadItems();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật tồn kho.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setConsuming(false);
    }
  }

  async function confirmWaste(e: React.FormEvent) {
    e.preventDefault();
    if (!wasteTarget) return;
    setWasting(true);
    try {
      const res = await fetch(`/api/fridge/${wasteTarget.id}/waste`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: wasteReason || "Hết hạn sử dụng" }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.warning(
          "Đã ghi nhận lãng phí",
          `"${wasteTarget.itemName}" đã chuyển vào lịch sử thực phẩm bị bỏ.`
        );
        setWasteTarget(null);
        await loadItems();
      } else {
        toast.error(json?.error?.message ?? "Không thể ghi nhận lãng phí.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setWasting(false);
    }
  }

  const expiryChips = [
    { key: "all", label: "Tất cả" },
    { key: "expiring", label: "Sắp hết hạn (≤ 3 ngày)" },
    { key: "expired", label: "Đã quá hạn" },
    { key: "fresh", label: "Còn hạn tốt" },
  ];

  const locationChips = [
    { key: "all", label: "Tất cả ngăn", count: stats.total },
    { key: "cooler", label: "Ngăn mát", count: stats.cooler },
    { key: "freezer", label: "Ngăn đông", count: stats.freezer },
    { key: "pantry", label: "Kệ khô", count: stats.pantry },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tủ lạnh & Tồn kho"
        description="Theo dõi số lượng còn lại, hạn sử dụng và xử lý nhanh thực phẩm sắp hết hạn."
        action={
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Thêm thực phẩm
          </Button>
        }
      />

      {/* Search & Filters — clean single toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              aria-label="Tìm thực phẩm theo tên"
              placeholder="Tìm thực phẩm theo tên..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Select
            value={locationFilter}
            items={locationChips.map((chip) => ({
              value: chip.key,
              label: `${chip.label} (${chip.count})`,
            }))}
            onValueChange={(val) => {
              if (val) setLocationFilter(val);
            }}
          >
            <SelectTrigger className="sm:w-52" aria-label="Lọc theo vị trí ngăn tủ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {locationChips.map((chip) => (
                <SelectItem key={chip.key} value={chip.key}>
                  {chip.label} ({chip.count})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {expiryChips.map((chip) => {
            const active = expiryFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setExpiryFilter(chip.key)}
                className={cn(
                  "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border-primary/25 bg-secondary text-secondary-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Items list — calm, clean, high-scannability cards (NO border-l-4, NO badge soup, NO repeated beige boxes) */}
      {loading ? (
        <Card className="divide-y divide-border-subtle">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-4 p-4">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-64" />
              </div>
              <Skeleton className="h-8 w-28" />
            </div>
          ))}
        </Card>
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={Refrigerator}
          title={
            q || expiryFilter !== "all" || locationFilter !== "all"
              ? "Không tìm thấy thực phẩm phù hợp"
              : "Tủ lạnh của bạn đang trống"
          }
          description={
            q || expiryFilter !== "all" || locationFilter !== "all"
              ? "Thử xóa bộ lọc hoặc tìm bằng từ khóa khác."
              : "Thêm thực phẩm mới hoặc chuyển đồ đã mua từ danh sách đi chợ vào tủ lạnh."
          }
          action={
            q || expiryFilter !== "all" || locationFilter !== "all" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQ("");
                  setExpiryFilter("all");
                  setLocationFilter("all");
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" />
                Thêm thực phẩm đầu tiên
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border-subtle">
            {visibleItems.map((item) => {
              const isExpired = item.expiryState === "expired";
              const isExpiring = item.expiryState === "expiring";

              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-surface-sunken/35 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  {/* Item info */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          isExpired ? "bg-destructive" : isExpiring ? "bg-warning" : "bg-success/60"
                        )}
                      />
                      <p className="text-sm font-semibold text-foreground sm:text-[15px]">
                        {item.itemName}
                      </p>
                      {(isExpired || isExpiring) && (
                        <Badge
                          variant={isExpired ? "danger" : "warning"}
                          className="px-2 py-0 text-[11px] tabular-nums"
                        >
                          {item.daysLeft < 0
                            ? `Quá hạn ${Math.abs(item.daysLeft)} ngày`
                            : item.daysLeft === 0
                              ? "Hết hạn hôm nay"
                              : `Còn ${item.daysLeft} ngày`}
                        </Badge>
                      )}
                      {!isExpired && !isExpiring && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          · Còn {item.daysLeft} ngày
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-4 text-xs text-muted-foreground">
                      <span>{item.categoryName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{locationLabel[item.storageLocation] ?? item.storageLocation}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">HSD {formatDateVN(item.expiryDate)}</span>
                      <button
                        type="button"
                        onClick={() => setTipTarget(item)}
                        className="ml-1 inline-flex cursor-pointer items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                        title={item.storageTip}
                        aria-label={`Xem mẹo bảo quản ${item.itemName}`}
                      >
                        <Info className="h-3.5 w-3.5" />
                        <span className="hidden underline decoration-border underline-offset-2 md:inline">
                          Bảo quản
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Quantity + actions */}
                  <div className="flex shrink-0 items-center justify-between gap-3 pl-4 sm:justify-end sm:pl-0">
                    <span className="text-sm font-semibold text-foreground tabular-nums sm:min-w-[84px] sm:text-right">
                      {formatQuantity(item.quantity)} {item.unitLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => openConsumeDialog(item)}>
                        <Utensils className="h-3.5 w-3.5" />
                        Đã dùng
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => setWasteTarget(item)}
                        aria-label={`Bỏ đi ${item.itemName}`}
                        title="Đánh dấu lãng phí / bỏ đi"
                        className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Dialog: Mẹo bảo quản */}
      <Dialog open={tipTarget !== null} onOpenChange={(open) => !open && setTipTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mẹo bảo quản · {tipTarget?.itemName}</DialogTitle>
            <DialogDescription>
              {tipTarget
                ? `${tipTarget.categoryName} · ${
                    locationLabel[tipTarget.storageLocation] ?? tipTarget.storageLocation
                  }`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-relaxed text-foreground">{tipTarget?.storageTip}</p>
          <div className="flex justify-end pt-2">
            <Button variant="outline" onClick={() => setTipTarget(null)}>
              Đóng
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Thêm thực phẩm mới */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Thêm thực phẩm vào tủ lạnh</DialogTitle>
            <DialogDescription>
              Nhập thông tin lô thực phẩm để hệ thống tự động theo dõi hạn sử dụng.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="fridge-add-name">Tên thực phẩm</Label>
              <Input
                id="fridge-add-name"
                placeholder="Vd: Thịt bò thăn, Cà chua bi..."
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                required
              />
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
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={adding}>
                {adding ? "Đang thêm..." : "Thêm vào tủ lạnh"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Ghi nhận đã sử dụng */}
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
              <Label htmlFor="consume-qty">Số lượng sử dụng ({consumeTarget?.unitLabel})</Label>
              <Input
                id="consume-qty"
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
              <Button type="submit" disabled={consuming}>
                {consuming ? "Đang cập nhật..." : "Xác nhận trừ kho"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Đánh dấu lãng phí */}
      <Dialog open={wasteTarget !== null} onOpenChange={(open) => !open && setWasteTarget(null)}>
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
              <Label htmlFor="waste-reason">Lý do</Label>
              <Input
                id="waste-reason"
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value)}
                placeholder="Hết hạn sử dụng, hỏng..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setWasteTarget(null)}>
                Hủy
              </Button>
              <Button type="submit" variant="destructive" disabled={wasting}>
                {wasting ? "Đang lưu..." : "Xác nhận bỏ đi"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
