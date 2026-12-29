"use client";

import {
  Lock,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Share2,
  ShoppingBasket,
  ShoppingCart,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  DeleteShoppingListDialog,
  EditShoppingItemDialog,
  EditShoppingListDialog,
  MoveToFridgeDialog,
} from "@/components/shopping/shopping-dialogs";
import { ShoppingItemRow } from "@/components/shopping/shopping-item-row";
import { ShoppingListSidebar } from "@/components/shopping/shopping-list-sidebar";
import type {
  FamilyMember,
  MoveDraft,
  ShoppingCatalogIngredient,
  ShoppingCategory,
  ShoppingItem,
  ShoppingListSummary,
  ShoppingUnit,
} from "@/components/shopping/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { suggestStorageLocation } from "@/lib/catalog";
import { addDaysISO, formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";

export default function ShoppingPage() {
  const router = useRouter();
  const [lists, setLists] = useState<ShoppingListSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [categories, setCategories] = useState<ShoppingCategory[]>([]);
  const [units, setUnits] = useState<ShoppingUnit[]>([]);
  const [catalogIngredients, setCatalogIngredients] = useState<ShoppingCatalogIngredient[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [syncTime, setSyncTime] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [listsPanelOpen, setListsPanelOpen] = useState(true);

  const [newListTitle, setNewListTitle] = useState("");
  const [newListPeriod, setNewListPeriod] = useState<"daily" | "weekly">("weekly");
  const [creatingList, setCreatingList] = useState(false);

  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemCatId, setItemCatId] = useState("");
  const [itemUnitId, setItemUnitId] = useState("");
  const [addingItem, setAddingItem] = useState(false);

  const [deleteListTarget, setDeleteListTarget] = useState<ShoppingListSummary | null>(null);
  const [editListTarget, setEditListTarget] = useState<ShoppingListSummary | null>(null);
  const [editListTitle, setEditListTitle] = useState("");
  const [editListPeriod, setEditListPeriod] = useState<"daily" | "weekly">("weekly");
  const [savingList, setSavingList] = useState(false);

  const [editItemTarget, setEditItemTarget] = useState<ShoppingItem | null>(null);
  const [editItemName, setEditItemName] = useState("");
  const [editItemQty, setEditItemQty] = useState("1");
  const [editItemNote, setEditItemNote] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  const [moveOpen, setMoveOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveDrafts, setMoveDrafts] = useState<MoveDraft[]>([]);

  const loadCatalog = useCallback(async () => {
    const [catRes, famRes] = await Promise.all([fetch("/api/catalog"), fetch("/api/family")]);
    if (catRes.ok) {
      const json = await catRes.json();
      setCategories(json.data.categories);
      setUnits(json.data.units);
      setCatalogIngredients(json.data.ingredients ?? []);
      if (json.data.categories.length > 0 && !itemCatId) setItemCatId(json.data.categories[0].id);
      if (json.data.units.length > 0 && !itemUnitId) setItemUnitId(json.data.units[0].id);
    }
    if (famRes.ok) {
      const famJson = await famRes.json();
      setMembers(famJson.data?.members ?? []);
    }
  }, [itemCatId, itemUnitId]);

  const loadLists = useCallback(async () => {
    try {
      const res = await fetch("/api/shopping-lists");
      if (!res.ok) return;
      const json = await res.json();
      const loaded: ShoppingListSummary[] = json.data ?? [];
      setLists(loaded);
      const urlListId =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("listId")
          : null;
      setSelectedId((prev) => {
        if (prev && loaded.some((l) => l.id === prev)) return prev;
        if (urlListId && loaded.some((l) => l.id === urlListId)) return urlListId;
        return loaded[0]?.id ?? null;
      });
    } finally {
      setLoadingLists(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string, showSpinner = false) => {
    if (showSpinner) setLoadingDetail(true);
    try {
      const res = await fetch(`/api/shopping-lists/${id}`);
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.data.items);
      const now = new Date();
      setSyncTime(
        `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
      );
    } finally {
      if (showSpinner) setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
    loadLists();
  }, [loadCatalog, loadLists]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId, true);
    else setItems([]);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    const source = new EventSource("/api/shopping-lists/events");
    source.onopen = () => setSseConnected(true);
    source.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data) as { type?: string; listId?: string };
        loadLists();
        if (selectedId && (!data.listId || data.listId === selectedId)) {
          loadDetail(selectedId, false);
        }
      } catch {
        // Bỏ qua heartbeat/dữ liệu không hợp lệ
      }
    };
    source.onerror = () => setSseConnected(false);
    return () => {
      setSseConnected(false);
      source.close();
    };
  }, [selectedId, loadDetail, loadLists]);

  useEffect(() => {
    if (sseConnected) return;
    const timer = setInterval(() => {
      loadLists();
      if (selectedId) loadDetail(selectedId, false);
    }, 15000);
    return () => clearInterval(timer);
  }, [sseConnected, selectedId, loadDetail, loadLists]);

  async function handleCreateList(e: React.FormEvent) {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    setCreatingList(true);
    try {
      const res = await fetch("/api/shopping-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newListTitle.trim(), periodType: newListPeriod }),
      });
      const json = await res.json();
      if (res.ok) {
        setNewListTitle("");
        setSelectedId(json.data.id);
        toast.success("Đã tạo danh sách mới", json.data.title);
        await loadLists();
      } else {
        toast.error(json?.error?.message ?? "Không thể tạo danh sách mua sắm.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setCreatingList(false);
    }
  }

  async function toggleShare(list: ShoppingListSummary) {
    try {
      const res = await fetch(`/api/shopping-lists/${list.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isShared: !list.isShared }),
      });
      if (res.ok) {
        toast.success(
          !list.isShared
            ? `Đã bật chia sẻ nhóm cho "${list.title}".`
            : `Đã chuyển "${list.title}" sang riêng tư.`
        );
        await loadLists();
      } else {
        const json = await res.json();
        toast.error(json?.error?.message ?? "Không thể thay đổi trạng thái chia sẻ.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    }
  }

  function openEditList(list: ShoppingListSummary) {
    setEditListTarget(list);
    setEditListTitle(list.title);
    setEditListPeriod(list.periodType === "daily" ? "daily" : "weekly");
  }

  async function saveEditList(e: React.FormEvent) {
    e.preventDefault();
    if (!editListTarget || !editListTitle.trim()) return;
    setSavingList(true);
    try {
      const res = await fetch(`/api/shopping-lists/${editListTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editListTitle.trim(), periodType: editListPeriod }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã cập nhật danh sách mua sắm.");
        setEditListTarget(null);
        await loadLists();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật danh sách.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSavingList(false);
    }
  }

  function openEditItem(item: ShoppingItem) {
    setEditItemTarget(item);
    setEditItemName(item.itemName);
    setEditItemQty(formatQuantity(item.quantity));
    setEditItemNote(item.note ?? "");
  }

  async function saveEditItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !editItemTarget || !editItemName.trim()) return;
    setSavingItem(true);
    try {
      const res = await fetch(`/api/shopping-lists/${selectedId}/items/${editItemTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: editItemName.trim(),
          quantity: Number(editItemQty),
          note: editItemNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã cập nhật mặt hàng.");
        setEditItemTarget(null);
        await loadDetail(selectedId);
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật mặt hàng.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSavingItem(false);
    }
  }

  async function confirmDeleteList() {
    if (!deleteListTarget) return;
    try {
      const res = await fetch(`/api/shopping-lists/${deleteListTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        const deletedTitle = deleteListTarget.title;
        if (selectedId === deleteListTarget.id) setSelectedId(null);
        setDeleteListTarget(null);
        toast.success(`Đã xóa danh sách "${deletedTitle}".`);
        await loadLists();
      } else {
        const json = await res.json();
        toast.error(json?.error?.message ?? "Không thể xóa danh sách.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !itemName.trim()) return;
    setAddingItem(true);
    try {
      const res = await fetch(`/api/shopping-lists/${selectedId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: itemName.trim(),
          quantity: Number(itemQty),
          categoryId: itemCatId,
          unitId: itemUnitId,
        }),
      });
      if (res.ok) {
        setItemName("");
        setItemQty("1");
        toast.success("Đã thêm mặt hàng vào danh sách.");
        await Promise.all([loadDetail(selectedId), loadLists()]);
        router.refresh();
      } else {
        const json = await res.json();
        toast.error(json?.error?.message ?? "Không thể thêm mặt hàng.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setAddingItem(false);
    }
  }

  async function togglePurchased(item: ShoppingItem) {
    if (!selectedId) return;
    const res = await fetch(`/api/shopping-lists/${selectedId}/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPurchased: !item.isPurchased }),
    });
    if (res.ok) {
      await Promise.all([loadDetail(selectedId), loadLists()]);
      router.refresh();
    } else {
      const json = await res.json();
      toast.error(json?.error?.message ?? "Không thể cập nhật trạng thái.");
    }
  }

  async function assignItem(itemId: string, assignedTo: string | null) {
    if (!selectedId) return;
    const res = await fetch(`/api/shopping-lists/${selectedId}/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignedTo }),
    });
    if (res.ok) {
      toast.success("Đã cập nhật người phụ trách mua.");
      await loadDetail(selectedId);
    } else {
      toast.error("Không thể phân công người mua.");
    }
  }

  async function deleteItem(item: ShoppingItem) {
    if (!selectedId) return;
    const res = await fetch(`/api/shopping-lists/${selectedId}/items/${item.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(`Đã xóa "${item.itemName}".`);
      await Promise.all([loadDetail(selectedId), loadLists()]);
      router.refresh();
    } else {
      toast.error("Không thể xóa mặt hàng.");
    }
  }

  function openMoveDialog() {
    const today = formatDateISO(new Date());
    const ready = items.filter((i) => i.isPurchased && !i.movedToFridge);
    setMoveDrafts(
      ready.map((i) => ({
        itemId: i.id,
        itemName: i.itemName,
        expiryDate: addDaysISO(today, i.defaultShelfLifeDays || 7),
        storageLocation: suggestStorageLocation(i.categorySlug),
      }))
    );
    setMoveOpen(true);
  }

  async function confirmMoveToFridge(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setMoving(true);
    try {
      const res = await fetch(`/api/shopping-lists/${selectedId}/move-to-fridge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: moveDrafts.map((d) => ({
            itemId: d.itemId,
            expiryDate: d.expiryDate,
            storageLocation: d.storageLocation,
          })),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(
          "Nhập kho thành công",
          `Đã chuyển ${json.data.movedCount} mặt hàng đã mua vào tủ lạnh.`
        );
        setMoveOpen(false);
        await Promise.all([loadDetail(selectedId), loadLists()]);
        router.refresh();
      } else {
        toast.error(json?.error?.message ?? "Không thể chuyển vào tủ lạnh.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setMoving(false);
    }
  }

  const grouped = items.reduce<Record<string, ShoppingItem[]>>((acc, item) => {
    const group = acc[item.categoryName] ?? [];
    group.push(item);
    acc[item.categoryName] = group;
    return acc;
  }, {});

  const readyToMoveCount = items.filter((i) => i.isPurchased && !i.movedToFridge).length;
  const activeList = lists.find((l) => l.id === selectedId) ?? null;
  const activePurchasedCount = items.filter((i) => i.isPurchased).length;
  const activeProgress =
    items.length > 0 ? Math.round((activePurchasedCount / items.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Danh sách mua sắm"
        description="Lập danh sách theo ngày hoặc tuần, chia sẻ cùng cả nhà và chuyển thẳng đồ đã mua vào tủ lạnh."
        action={
          syncTime && activeList ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-card px-3 py-1 text-xs text-muted-foreground shadow-soft">
              <RefreshCw className={`size-3 ${sseConnected ? "text-success" : "text-primary"}`} />
              {sseConnected ? "Trực tiếp" : "Tự đồng bộ"} · {syncTime}
            </span>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {listsPanelOpen && (
          <ShoppingListSidebar
            lists={lists}
            selectedId={selectedId}
            loadingLists={loadingLists}
            newListTitle={newListTitle}
            setNewListTitle={setNewListTitle}
            newListPeriod={newListPeriod}
            setNewListPeriod={setNewListPeriod}
            creatingList={creatingList}
            onCreateList={handleCreateList}
            onSelectList={setSelectedId}
            onEditList={openEditList}
            onDeleteList={setDeleteListTarget}
          />
        )}

        <Card className={listsPanelOpen ? "lg:col-span-8" : "lg:col-span-12"}>
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setListsPanelOpen((v) => !v)}
                    aria-label={
                      listsPanelOpen ? "Ẩn cột danh sách để mở rộng" : "Hiện cột danh sách mua sắm"
                    }
                    title={listsPanelOpen ? "Thu gọn cột danh sách" : "Hiện cột danh sách"}
                    className="hidden text-muted-foreground hover:text-foreground lg:inline-flex"
                  >
                    {listsPanelOpen ? (
                      <PanelLeftClose className="size-4" />
                    ) : (
                      <PanelLeftOpen className="size-4" />
                    )}
                  </Button>
                  <CardTitle className="text-lg">
                    {activeList?.title ?? "Chi tiết danh sách"}
                  </CardTitle>
                  {activeList && (
                    <Badge variant={activeList.isShared ? "success" : "muted"}>
                      {activeList.isShared ? (
                        <>
                          <Share2 className="size-3" /> Đang chia sẻ
                        </>
                      ) : (
                        <>
                          <Lock className="size-3" /> Riêng tư
                        </>
                      )}
                    </Badge>
                  )}
                </div>
                {activeList && (
                  <CardDescription>
                    {activeList.periodType === "weekly" ? "Danh sách tuần" : "Danh sách ngày"} ·{" "}
                    {formatDateVN(activeList.targetDate)} · {activePurchasedCount}/{items.length}{" "}
                    mặt hàng đã mua
                  </CardDescription>
                )}
              </div>

              {activeList && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => toggleShare(activeList)}>
                    <Share2 className="size-3.5" />
                    {activeList.isShared ? "Tắt chia sẻ" : "Chia sẻ nhóm"}
                  </Button>
                  <Button
                    size="sm"
                    variant={readyToMoveCount > 0 ? "default" : "secondary"}
                    disabled={readyToMoveCount === 0}
                    onClick={openMoveDialog}
                  >
                    <PackagePlus className="size-4" />
                    Chuyển vào tủ ({readyToMoveCount})
                  </Button>
                </div>
              )}
            </div>

            {activeList && items.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>Tiến độ hoàn thành</span>
                  <span className="font-semibold text-foreground">{activeProgress}%</span>
                </div>
                <Progress
                  value={activeProgress}
                  variant={activeProgress === 100 ? "success" : "warm"}
                  aria-label="Tiến độ mua sắm hiện tại"
                />
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            {!selectedId ? (
              <EmptyState
                icon={ShoppingCart}
                title="Chọn một danh sách mua sắm"
                description="Chọn danh sách bên trái hoặc tạo danh sách mới để bắt đầu thêm thực phẩm cần mua."
              />
            ) : (
              <>
                <form
                  onSubmit={handleAddItem}
                  className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
                >
                  <Input
                    className="sm:col-span-4"
                    list="shopping-catalog-options"
                    aria-label="Tên thực phẩm"
                    placeholder="Tên thực phẩm (vd: Cà chua)..."
                    value={itemName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItemName(val);
                      const matched = catalogIngredients.find(
                        (ing) => ing.name.toLowerCase() === val.trim().toLowerCase()
                      );
                      if (matched) {
                        setItemCatId(matched.categoryId);
                        setItemUnitId(matched.defaultUnitId);
                      }
                    }}
                    required
                  />
                  {catalogIngredients.length > 0 && (
                    <datalist id="shopping-catalog-options">
                      {catalogIngredients.map((ing) => (
                        <option key={ing.id} value={ing.name} />
                      ))}
                    </datalist>
                  )}
                  <div className="flex gap-1.5 sm:col-span-3">
                    <Input
                      className="w-20 shrink-0"
                      aria-label="Số lượng"
                      type="number"
                      step="any"
                      min="0.01"
                      value={itemQty}
                      onChange={(e) => setItemQty(e.target.value)}
                      required
                    />
                    <Select
                      value={itemUnitId}
                      items={units.map((u) => ({ value: u.id, label: u.label }))}
                      onValueChange={(val) => {
                        if (val) setItemUnitId(val);
                      }}
                    >
                      <SelectTrigger aria-label="Đơn vị">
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
                  <Select
                    value={itemCatId}
                    items={categories.map((c) => ({ value: c.id, label: c.name }))}
                    onValueChange={(val) => {
                      if (val) setItemCatId(val);
                    }}
                  >
                    <SelectTrigger className="sm:col-span-3" aria-label="Danh mục">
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
                  <Button type="submit" className="sm:col-span-2" disabled={addingItem}>
                    <Plus className="size-4" />
                    Thêm
                  </Button>
                </form>

                {loadingDetail ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((i) => (
                      <Skeleton key={i} className="h-14 w-full rounded-xl" />
                    ))}
                  </div>
                ) : Object.keys(grouped).length === 0 ? (
                  <EmptyState
                    compact
                    icon={ShoppingBasket}
                    title="Danh sách này đang trống"
                    description="Thêm vài món cần mua ở thanh phía trên để bắt đầu đi chợ nhé."
                  />
                ) : (
                  <div className="space-y-4">
                    {Object.entries(grouped).map(([categoryName, catItems]) => (
                      <div key={categoryName} className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <h4 className="text-xs font-semibold text-muted-foreground">
                            {categoryName}
                          </h4>
                          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                            {catItems.filter((i) => i.isPurchased).length}/{catItems.length}
                          </span>
                        </div>
                        <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-card">
                          {catItems.map((item) => (
                            <ShoppingItemRow
                              key={item.id}
                              item={item}
                              members={members}
                              onTogglePurchased={togglePurchased}
                              onAssign={assignItem}
                              onEdit={openEditItem}
                              onDelete={deleteItem}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {activeList && readyToMoveCount > 0 && (
        <div className="sticky bottom-22 z-20 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-xl border border-primary/25 bg-card/95 px-4 py-3 shadow-elevated backdrop-blur-sm md:bottom-4">
          <p className="text-xs font-medium text-foreground sm:text-sm">
            <span className="font-semibold text-primary tabular-nums">{readyToMoveCount}</span> món
            đã mua sẵn sàng nhập kho tủ lạnh
          </p>
          <Button size="sm" onClick={openMoveDialog} className="shrink-0">
            <PackagePlus className="size-4" />
            Chuyển vào tủ
          </Button>
        </div>
      )}

      <MoveToFridgeDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        moveDrafts={moveDrafts}
        setMoveDrafts={setMoveDrafts}
        moving={moving}
        onSubmit={confirmMoveToFridge}
      />
      <EditShoppingListDialog
        target={editListTarget}
        onClose={() => setEditListTarget(null)}
        title={editListTitle}
        setTitle={setEditListTitle}
        period={editListPeriod}
        setPeriod={setEditListPeriod}
        saving={savingList}
        onSubmit={saveEditList}
      />
      <EditShoppingItemDialog
        target={editItemTarget}
        onClose={() => setEditItemTarget(null)}
        name={editItemName}
        setName={setEditItemName}
        qty={editItemQty}
        setQty={setEditItemQty}
        note={editItemNote}
        setNote={setEditItemNote}
        saving={savingItem}
        onSubmit={saveEditItem}
      />
      <DeleteShoppingListDialog
        target={deleteListTarget}
        onClose={() => setDeleteListTarget(null)}
        onConfirm={confirmDeleteList}
      />
    </div>
  );
}
