"use client";

import { AlignJustify, List, Plus, Refrigerator, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FridgeAddDialog,
  FridgeConsumeDialog,
  FridgeDeleteDialog,
  FridgeEditDialog,
  FridgeTipDialog,
  FridgeWasteDialog,
} from "@/components/fridge/fridge-dialogs";
import { FridgeItemRow } from "@/components/fridge/fridge-item-row";
import type {
  FridgeCatalogIngredient,
  FridgeCategory,
  FridgeDensity,
  FridgeItem,
  FridgeUnit,
} from "@/components/fridge/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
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
import { addDaysISO, cn, formatDateISO, formatQuantity } from "@/lib/utils";

const DENSITY_STORAGE_KEY = "fridge_density";

export default function FridgePage() {
  const router = useRouter();
  const [items, setItems] = useState<FridgeItem[]>([]);
  const [categories, setCategories] = useState<FridgeCategory[]>([]);
  const [units, setUnits] = useState<FridgeUnit[]>([]);
  const [catalogIngredients, setCatalogIngredients] = useState<FridgeCatalogIngredient[]>([]);
  const [q, setQ] = useState("");
  const [expiryFilter, setExpiryFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [density, setDensity] = useState<FridgeDensity>("comfortable");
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

  // Edit, Delete & Tip dialogs
  const [editTarget, setEditTarget] = useState<FridgeItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editQty, setEditQty] = useState("1");
  const [editLocation, setEditLocation] = useState("cooler");
  const [editExpiry, setEditExpiry] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FridgeItem | null>(null);
  const [tipTarget, setTipTarget] = useState<FridgeItem | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(DENSITY_STORAGE_KEY);
    if (saved === "compact" || saved === "comfortable") {
      setDensity(saved);
    }
    const params = new URLSearchParams(window.location.search);
    const exp = params.get("expiryState");
    const loc = params.get("location");
    const queryParam = params.get("q");
    const action = params.get("action");
    if (exp && ["all", "expiring", "expired", "fresh"].includes(exp)) setExpiryFilter(exp);
    if (loc && ["all", "cooler", "freezer", "pantry"].includes(loc)) setLocationFilter(loc);
    if (queryParam) setQ(queryParam);
    if (action === "add") setAddOpen(true);
    setInitializedFromUrl(true);
  }, []);

  function updateDensity(next: FridgeDensity) {
    setDensity(next);
    localStorage.setItem(DENSITY_STORAGE_KEY, next);
  }

  const loadCatalog = useCallback(async () => {
    const res = await fetch("/api/catalog");
    if (!res.ok) return;
    const json = await res.json();
    setCategories(json.data.categories);
    setUnits(json.data.units);
    setCatalogIngredients(json.data.ingredients ?? []);
    if (json.data.categories.length > 0 && !categoryId) setCategoryId(json.data.categories[0].id);
    if (json.data.units.length > 0 && !unitId) setUnitId(json.data.units[0].id);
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

  const visibleItems = useMemo(
    () =>
      locationFilter === "all" ? items : items.filter((i) => i.storageLocation === locationFilter),
    [items, locationFilter]
  );

  const stats = useMemo(
    () => ({
      total: items.length,
      cooler: items.filter((i) => i.storageLocation === "cooler").length,
      freezer: items.filter((i) => i.storageLocation === "freezer").length,
      pantry: items.filter((i) => i.storageLocation === "pantry").length,
    }),
    [items]
  );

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
        router.refresh();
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

  async function confirmConsume(e: React.FormEvent) {
    e.preventDefault();
    if (!consumeTarget) return;
    setConsuming(true);
    try {
      const res = await fetch(`/api/fridge/${consumeTarget.id}/consume`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: Number(consumeQty), unitCode: consumeUnitCode }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(`Đã trừ tồn kho cho "${consumeTarget.itemName}".`);
        setConsumeTarget(null);
        await loadItems();
        router.refresh();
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
        router.refresh();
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
      router.refresh();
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
        router.refresh();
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

  const hasFilters =
    Boolean(q) || expiryFilter !== "all" || locationFilter !== "all" || categoryFilter !== "all";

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

      {/* Search & Filters */}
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
            <SelectTrigger className="sm:w-52" aria-label="Lọc theo danh mục">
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
          {/* Density toggle */}
          <fieldset
            aria-label="Mật độ hiển thị"
            className="inline-flex h-9.5 shrink-0 items-center rounded-xl border border-border-subtle bg-surface-sunken p-1"
          >
            <button
              type="button"
              onClick={() => updateDensity("comfortable")}
              aria-pressed={density === "comfortable"}
              title="Chế độ thoáng"
              className={cn(
                "inline-flex h-full cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors",
                density === "comfortable"
                  ? "bg-card text-foreground shadow-soft"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <List className="size-3.5" />
              <span>Thoáng</span>
            </button>
            <button
              type="button"
              onClick={() => updateDensity("compact")}
              aria-pressed={density === "compact"}
              title="Chế độ gọn"
              className={cn(
                "inline-flex h-full cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors",
                density === "compact"
                  ? "bg-card text-foreground shadow-soft"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <AlignJustify className="size-3.5" />
              <span>Gọn</span>
            </button>
          </fieldset>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Lọc theo vị trí ngăn tủ"
            className="inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-xl border border-border-subtle bg-surface-sunken p-1"
          >
            {locationChips.map((chip) => {
              const active = locationFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setLocationFilter(chip.key)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                    active
                      ? "bg-card text-foreground shadow-soft"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span>{chip.key === "all" ? "Tất cả" : chip.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums",
                      active
                        ? "bg-secondary text-secondary-foreground"
                        : "bg-background/60 text-muted-foreground"
                    )}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {expiryChips.map((chip) => {
              const active = expiryFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setExpiryFilter(chip.key)}
                  className={cn(
                    "cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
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
      </div>

      {/* Items list */}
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
          title={hasFilters ? "Không tìm thấy thực phẩm phù hợp" : "Tủ lạnh của bạn đang trống"}
          description={
            hasFilters
              ? "Thử xóa bộ lọc hoặc tìm bằng từ khóa khác."
              : "Thêm thực phẩm mới hoặc chuyển đồ đã mua từ danh sách đi chợ vào tủ lạnh."
          }
          action={
            hasFilters ? (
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
            {visibleItems.map((item) => (
              <FridgeItemRow
                key={item.id}
                item={item}
                density={density}
                onShowTip={setTipTarget}
                onConsume={openConsumeDialog}
                onEdit={openEditDialog}
                onWaste={setWasteTarget}
                onDelete={setDeleteTarget}
              />
            ))}
          </ul>
        </Card>
      )}

      <FridgeTipDialog target={tipTarget} onClose={() => setTipTarget(null)} />
      <FridgeAddDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={handleAdd}
        adding={adding}
        itemName={itemName}
        setItemName={setItemName}
        quantity={quantity}
        setQuantity={setQuantity}
        unitId={unitId}
        setUnitId={setUnitId}
        categoryId={categoryId}
        setCategoryId={setCategoryId}
        storageLocation={storageLocation}
        setStorageLocation={setStorageLocation}
        expiryDate={expiryDate}
        setExpiryDate={setExpiryDate}
        categories={categories}
        units={units}
        catalogIngredients={catalogIngredients}
      />
      <FridgeConsumeDialog
        target={consumeTarget}
        onClose={() => setConsumeTarget(null)}
        onSubmit={confirmConsume}
        consuming={consuming}
        consumeQty={consumeQty}
        setConsumeQty={setConsumeQty}
        consumeUnitCode={consumeUnitCode}
        setConsumeUnitCode={setConsumeUnitCode}
        units={units}
      />
      <FridgeWasteDialog
        target={wasteTarget}
        onClose={() => setWasteTarget(null)}
        onSubmit={confirmWaste}
        wasting={wasting}
        wasteReason={wasteReason}
        setWasteReason={setWasteReason}
      />
      <FridgeEditDialog
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onSubmit={confirmEdit}
        saving={savingEdit}
        editName={editName}
        setEditName={setEditName}
        editQty={editQty}
        setEditQty={setEditQty}
        editLocation={editLocation}
        setEditLocation={setEditLocation}
        editExpiry={editExpiry}
        setEditExpiry={setEditExpiry}
      />
      <FridgeDeleteDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
