"use client";

import { Info, Pencil, Plus, Refrigerator, Search, Trash2, Utensils, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { Card } from "@/components/ui/card";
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
  const [categoryFilter, setCategoryFilter] = useState("all");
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
  const [consumeUnitCode, setConsumeUnitCode] = useState("g");
  const [consuming, setConsuming] = useState(false);
  const [wasteTarget, setWasteTarget] = useState<FridgeItem | null>(null);
  const [wasteReason, setWasteReason] = useState("Hết hạn sử dụng");
  const [wasting, setWasting] = useState(false);

  // Edit & Delete dialogs
  const [editTarget, setEditTarget] = useState<FridgeItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editQty, setEditQty] = useState("1");
  const [editLocation, setEditLocation] = useState("cooler");
  const [editExpiry, setEditExpiry] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FridgeItem | null>(null);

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
      if (categoryFilter !== "all") params.set("categoryId", categoryFilter);
      const res = await fetch(`/api/fridge?${params.toString()}`);
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [q, expiryFilter, categoryFilter]);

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
    setConsumeUnitCode(item.unitCode);
    setConsumeQty(formatQuantity(Math.min(1, Number(item.quantity))));
  }

  function getCompatibleUnits(unitCode: string): Array<{ code: string; label: string }> {
    if (unitCode === "g" || unitCode === "kg") {
      return [
        { code: "g", label: "g" },
        { code: "kg", label: "kg" },
      ];
    }
    if (unitCode === "ml" || unitCode === "l") {
      return [
        { code: "ml", label: "ml" },
        { code: "l", label: "lít" },
      ];
    }
    const found = units.find((u) => u.code === unitCode);
    return [{ code: unitCode, label: found?.label ?? unitCode }];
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
          unitCode: consumeUnitCode,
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

  function openEditDialog(item: FridgeItem) {
    setEditTarget(item);
    setEditName(item.itemName);
    setEditQty(formatQuantity(item.quantity));
    setEditLocation(item.storageLocation);
    setEditExpiry(item.expiryDate);
  }

  async function confirmEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/fridge/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: editName.trim(),
          quantity: Number(editQty),
          storageLocation: editLocation,
          expiryDate: editExpiry,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(`Đã cập nhật "${editName.trim()}".`);
        setEditTarget(null);
        await loadItems();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật thực phẩm.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/fridge/${deleteTarget.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      toast.success(`Đã xóa lô "${deleteTarget.itemName}".`);
      setDeleteTarget(null);
      await loadItems();
    } else {
      setDeleteTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa thực phẩm.");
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
            <Plus className="size-4" />
            Thêm thực phẩm
          </Button>
        }
      />

      {/* Search & Filters — clean single toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              aria-label="Tìm thực phẩm theo tên"
              placeholder="Tìm thực phẩm theo tên..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Select
            value={categoryFilter}
            items={[
              { value: "all", label: "Tất cả danh mục" },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ]}
            onValueChange={(val) => {
              if (val) setCategoryFilter(val);
            }}
          >
            <SelectTrigger className="sm:w-48" aria-label="Lọc theo danh mục">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả danh mục</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
            q || expiryFilter !== "all" || locationFilter !== "all" || categoryFilter !== "all"
              ? "Không tìm thấy thực phẩm phù hợp"
              : "Tủ lạnh của bạn đang trống"
          }
          description={
            q || expiryFilter !== "all" || locationFilter !== "all" || categoryFilter !== "all"
              ? "Thử xóa bộ lọc hoặc tìm bằng từ khóa khác."
              : "Thêm thực phẩm mới hoặc chuyển đồ đã mua từ danh sách đi chợ vào tủ lạnh."
          }
          action={
            q || expiryFilter !== "all" || locationFilter !== "all" || categoryFilter !== "all" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQ("");
                  setExpiryFilter("all");
                  setLocationFilter("all");
                  setCategoryFilter("all");
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="size-4" />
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
                          "size-2 shrink-0 rounded-full",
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
                        <Info className="size-3.5" />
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
                        <Utensils className="size-3.5" />
                        Đã dùng
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => openEditDialog(item)}
                        aria-label={`Sửa ${item.itemName}`}
                        title="Chỉnh sửa lô thực phẩm"
                        className="text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => setWasteTarget(item)}
                        aria-label={`Bỏ đi ${item.itemName}`}
                        title="Đánh dấu lãng phí / bỏ đi"
                        className="text-muted-foreground hover:bg-warning-subtle hover:text-warning"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Xóa nhầm ${item.itemName}`}
                        title="Xóa bản ghi nhập nhầm"
                        className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                      >
                        <X className="size-4" />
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
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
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
          <DialogBody className="space-y-4">
            <p className="text-sm leading-relaxed text-foreground">{tipTarget?.storageTip}</p>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setTipTarget(null)}>
                Đóng
              </Button>
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Thêm thực phẩm mới */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm thực phẩm vào tủ lạnh</DialogTitle>
            <DialogDescription>
              Nhập thông tin lô thực phẩm để hệ thống tự động theo dõi hạn sử dụng.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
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
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Ghi nhận đã sử dụng */}
      <Dialog
        open={consumeTarget !== null}
        onOpenChange={(open) => !open && setConsumeTarget(null)}
      >
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Ghi nhận đã sử dụng</DialogTitle>
            <DialogDescription>
              {consumeTarget
                ? `Tối đa ${formatQuantity(consumeTarget.quantity)} ${consumeTarget.unitLabel} "${consumeTarget.itemName}".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={confirmConsume} className="space-y-4">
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
                    items={
                      consumeTarget
                        ? getCompatibleUnits(consumeTarget.unitCode).map((u) => ({
                            value: u.code,
                            label: u.label,
                          }))
                        : []
                    }
                    onValueChange={(val) => {
                      if (val) setConsumeUnitCode(val);
                    }}
                  >
                    <SelectTrigger id="consume-unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {consumeTarget &&
                        getCompatibleUnits(consumeTarget.unitCode).map((u) => (
                          <SelectItem key={u.code} value={u.code}>
                            {u.label}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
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
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Đánh dấu lãng phí */}
      <Dialog open={wasteTarget !== null} onOpenChange={(open) => !open && setWasteTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Đánh dấu thực phẩm lãng phí</DialogTitle>
            <DialogDescription>
              {wasteTarget
                ? `Chuyển "${wasteTarget.itemName}" vào lịch sử thực phẩm bị hủy/hết hạn.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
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
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Chỉnh sửa lô thực phẩm */}
      <Dialog open={editTarget !== null} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Chỉnh sửa lô thực phẩm</DialogTitle>
            <DialogDescription>
              Cập nhật tên, số lượng (tự ghi lịch sử điều chỉnh), ngăn lưu trữ hoặc hạn dùng.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={confirmEdit} className="space-y-3.5">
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
                  <Label htmlFor="edit-fridge-qty">Số lượng ({editTarget?.unitLabel})</Label>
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
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: Xóa bản ghi nhập nhầm */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa bản ghi nhập nhầm?</AlertDialogTitle>
            <AlertDialogDescription>
              Bản ghi &ldquo;{deleteTarget?.itemName}&rdquo; sẽ bị xóa khỏi tủ lạnh (không tính vào
              lãng phí). Nếu thực phẩm bị hỏng/hết hạn, hãy dùng nút đánh dấu lãng phí.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Xóa bản ghi</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
