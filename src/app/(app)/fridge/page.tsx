"use client";

import { AlignJustify, List, Plus, Refrigerator, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  FridgeAddDialog,
  FridgeConsumeDialog,
  FridgeDeleteDialog,
  FridgeEditDialog,
  FridgeTipDialog,
  FridgeWasteDialog,
} from "@/components/fridge/fridge-dialogs";
import { FridgeItemRow } from "@/components/fridge/fridge-item-row";
import type { FridgeDensity, FridgeItem } from "@/components/fridge/types";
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
import {
  useConsumeFridgeItemMutation,
  useCreateFridgeItemMutation,
  useDeleteFridgeItemMutation,
  useFridgeItemsQuery,
  useUpdateFridgeItemMutation,
  useWasteFridgeItemMutation,
} from "@/hooks/queries/use-fridge";
import { useCatalog } from "@/hooks/queries/use-shared";
import { getApiErrorMessage } from "@/lib/api-client";
import { addDaysISO, cn, formatDateISO, formatQuantity } from "@/lib/utils";

const DENSITY_STORAGE_KEY = "fridge_density";
const EMPTY_ITEMS: FridgeItem[] = [];

const VALID_EXPIRY_FILTERS = new Set(["all", "expiring", "expired", "fresh"]);
const VALID_LOCATION_FILTERS = new Set(["all", "cooler", "freezer", "pantry"]);

function FridgePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialExpiry = searchParams.get("expiryState");
  const initialLocation = searchParams.get("location");
  const initialQ = searchParams.get("q") ?? "";
  const initialAction = searchParams.get("action");

  const [q, setQ] = useState(initialQ);
  const [expiryFilter, setExpiryFilter] = useState(
    initialExpiry && VALID_EXPIRY_FILTERS.has(initialExpiry) ? initialExpiry : "all"
  );
  const [locationFilter, setLocationFilter] = useState(
    initialLocation && VALID_LOCATION_FILTERS.has(initialLocation) ? initialLocation : "all"
  );
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [density, setDensity] = useState<FridgeDensity>("comfortable");

  // Add dialog states
  const [addOpen, setAddOpen] = useState(initialAction === "add");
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
  const [wasteTarget, setWasteTarget] = useState<FridgeItem | null>(null);
  const [wasteReason, setWasteReason] = useState("Hết hạn sử dụng");

  // Edit, Delete & Tip dialogs
  const [editTarget, setEditTarget] = useState<FridgeItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editQty, setEditQty] = useState("1");
  const [editLocation, setEditLocation] = useState("cooler");
  const [editExpiry, setEditExpiry] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<FridgeItem | null>(null);
  const [tipTarget, setTipTarget] = useState<FridgeItem | null>(null);

  const catalogQuery = useCatalog();
  const categories = catalogQuery.data?.categories ?? [];
  const units = catalogQuery.data?.units ?? [];
  const catalogIngredients = catalogQuery.data?.ingredients ?? [];

  const itemsQuery = useFridgeItemsQuery({
    q,
    expiryState: expiryFilter,
    categoryId: categoryFilter,
  });
  const items = itemsQuery.data ?? EMPTY_ITEMS;
  const loading = itemsQuery.isPending;

  const createMutation = useCreateFridgeItemMutation();
  const consumeMutation = useConsumeFridgeItemMutation();
  const updateMutation = useUpdateFridgeItemMutation();
  const deleteMutation = useDeleteFridgeItemMutation();
  const wasteMutation = useWasteFridgeItemMutation();

  useEffect(() => {
    const saved = localStorage.getItem(DENSITY_STORAGE_KEY);
    if (saved === "compact" || saved === "comfortable") {
      setDensity(saved);
    }
  }, []);

  useEffect(() => {
    const exp = searchParams.get("expiryState");
    const loc = searchParams.get("location");
    const queryParam = searchParams.get("q");
    const action = searchParams.get("action");
    if (exp && VALID_EXPIRY_FILTERS.has(exp)) setExpiryFilter(exp);
    if (loc && VALID_LOCATION_FILTERS.has(loc)) setLocationFilter(loc);
    if (queryParam !== null) setQ(queryParam);
    if (action === "add") setAddOpen(true);
  }, [searchParams]);

  useEffect(() => {
    if (categories.length > 0) {
      setCategoryId((prev) => prev || categories[0].id);
    }
    if (units.length > 0) {
      setUnitId((prev) => prev || units[0].id);
    }
  }, [categories, units]);

  function updateDensity(next: FridgeDensity) {
    setDensity(next);
    localStorage.setItem(DENSITY_STORAGE_KEY, next);
  }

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
    const name = itemName.trim();
    try {
      await createMutation.mutateAsync({
        itemName: name,
        quantity: Number(quantity),
        categoryId,
        unitId,
        storageLocation,
        expiryDate,
      });
      toast.success("Đã thêm vào tủ lạnh", `${name} đã được nhập kho.`);
      setItemName("");
      setQuantity("1");
      setAddOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể thêm thực phẩm."));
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
    try {
      await consumeMutation.mutateAsync({
        id: consumeTarget.id,
        quantity: Number(consumeQty),
        unitCode: consumeUnitCode,
      });
      toast.success(`Đã trừ tồn kho cho "${consumeTarget.itemName}".`);
      setConsumeTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể cập nhật tồn kho."));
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
    try {
      await updateMutation.mutateAsync({
        id: editTarget.id,
        itemName: editName.trim(),
        quantity: Number(editQty),
        storageLocation: editLocation,
        expiryDate: editExpiry,
      });
      toast.success(`Đã cập nhật "${editName.trim()}".`);
      setEditTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể cập nhật thực phẩm."));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success(`Đã xóa lô "${deleteTarget.itemName}".`);
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể xóa thực phẩm."));
    } finally {
      setDeleteTarget(null);
    }
  }

  async function confirmWaste(e: React.FormEvent) {
    e.preventDefault();
    if (!wasteTarget) return;
    try {
      await wasteMutation.mutateAsync({
        id: wasteTarget.id,
        reason: wasteReason || "Hết hạn sử dụng",
      });
      toast.warning(
        "Đã ghi nhận lãng phí",
        `"${wasteTarget.itemName}" đã chuyển vào lịch sử thực phẩm bị bỏ.`
      );
      setWasteTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể ghi nhận lãng phí."));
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
        adding={createMutation.isPending}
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
        consuming={consumeMutation.isPending}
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
        wasting={wasteMutation.isPending}
        wasteReason={wasteReason}
        setWasteReason={setWasteReason}
      />
      <FridgeEditDialog
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onSubmit={confirmEdit}
        saving={updateMutation.isPending}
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

export default function FridgePage() {
  return (
    <Suspense fallback={null}>
      <FridgePageContent />
    </Suspense>
  );
}
