"use client";

import {
  CheckCircle2,
  Circle,
  Lock,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  ShoppingBasket,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { addDaysISO, formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";

interface Category {
  id: string;
  name: string;
}
interface Unit {
  id: string;
  code: string;
  label: string;
}
interface ShoppingListSummary {
  id: string;
  title: string;
  periodType: string;
  targetDate: string;
  isShared: boolean;
  totalItems: number;
  purchasedCount: number;
}
interface ShoppingItem {
  id: string;
  itemName: string;
  categoryName: string;
  defaultShelfLifeDays: number;
  quantity: string;
  unitLabel: string;
  isPurchased: boolean;
  movedToFridge: boolean;
  assignedTo: string | null;
  assignedToName: string | null;
  note: string | null;
}
interface FamilyMember {
  userId: string;
  fullName: string;
}
interface MoveDraft {
  itemId: string;
  itemName: string;
  expiryDate: string;
  storageLocation: "cooler" | "freezer" | "pantry";
}

export default function ShoppingPage() {
  const [lists, setLists] = useState<ShoppingListSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [syncTime, setSyncTime] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const [newListTitle, setNewListTitle] = useState("");
  const [newListPeriod, setNewListPeriod] = useState<"daily" | "weekly">("weekly");
  const [creatingList, setCreatingList] = useState(false);

  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemCatId, setItemCatId] = useState("");
  const [itemUnitId, setItemUnitId] = useState("");
  const [addingItem, setAddingItem] = useState(false);

  // Dialog states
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
      if (json.data.categories.length > 0 && !itemCatId) {
        setItemCatId(json.data.categories[0].id);
      }
      if (json.data.units.length > 0 && !itemUnitId) {
        setItemUnitId(json.data.units[0].id);
      }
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
      setLists(json.data);
      if (!selectedId && json.data.length > 0) {
        setSelectedId(json.data[0].id);
      }
    } finally {
      setLoadingLists(false);
    }
  }, [selectedId]);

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

  // Real-time đồng bộ nhóm gia đình qua SSE (tự fallback polling 15s nếu mất kết nối)
  useEffect(() => {
    const source = new EventSource("/api/shopping-lists/events");

    source.onopen = () => {
      setSseConnected(true);
    };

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

    source.onerror = () => {
      setSseConnected(false);
    };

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
        body: JSON.stringify({
          title: editListTitle.trim(),
          periodType: editListPeriod,
        }),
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
      const res = await fetch(`/api/shopping-lists/${deleteListTarget.id}`, {
        method: "DELETE",
      });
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
        storageLocation: "cooler",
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
        {/* Left: Lists sidebar */}
        <Card className="h-fit lg:col-span-4">
          <CardHeader>
            <CardTitle>Các danh sách ({lists.length})</CardTitle>
            <CardDescription>
              Tạo mới hoặc chọn một danh sách để xem chi tiết mặt hàng.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleCreateList}
              className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3"
            >
              <Label htmlFor="new-list-title" className="sr-only">
                Tên danh sách mới
              </Label>
              <Input
                id="new-list-title"
                placeholder="Vd: Đi chợ cuối tuần..."
                value={newListTitle}
                onChange={(e) => setNewListTitle(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Select
                  value={newListPeriod}
                  items={{
                    daily: "Theo ngày",
                    weekly: "Theo tuần",
                  }}
                  onValueChange={(val) => {
                    if (val) setNewListPeriod(val as "daily" | "weekly");
                  }}
                >
                  <SelectTrigger aria-label="Chu kỳ mua sắm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Theo ngày</SelectItem>
                    <SelectItem value="weekly">Theo tuần</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="submit" disabled={creatingList}>
                  <Plus className="size-4" />
                  Tạo
                </Button>
              </div>
            </form>

            {loadingLists ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-18 w-full rounded-xl" />
                ))}
              </div>
            ) : lists.length === 0 ? (
              <EmptyState
                compact
                icon={ShoppingBasket}
                title="Chưa có danh sách nào"
                description="Hãy tạo danh sách mua sắm đầu tiên ở ô phía trên."
              />
            ) : (
              <div className="space-y-2">
                {lists.map((l) => {
                  const pct =
                    l.totalItems > 0 ? Math.round((l.purchasedCount / l.totalItems) * 100) : 0;
                  const active = selectedId === l.id;
                  const done = l.totalItems > 0 && l.purchasedCount === l.totalItems;

                  return (
                    <div
                      key={l.id}
                      className={`rounded-xl border p-3 transition-all ${
                        active
                          ? "border-primary/35 bg-secondary/60 shadow-soft"
                          : "border-border-subtle bg-card hover:border-border hover:bg-surface-sunken/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(l.id)}
                          className="min-w-0 flex-1 cursor-pointer text-left outline-none"
                        >
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {l.title}
                            </p>
                            {l.isShared && (
                              <Share2
                                className="size-3 shrink-0 text-success"
                                aria-label="Đang chia sẻ"
                              />
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {l.periodType === "weekly" ? "Tuần" : "Ngày"} ·{" "}
                            {formatDateVN(l.targetDate)}
                          </p>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Sửa danh sách ${l.title}`}
                            title="Sửa danh sách"
                            onClick={() => openEditList(l)}
                            className="text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Xóa danh sách ${l.title}`}
                            title="Xóa danh sách"
                            onClick={() => setDeleteListTarget(l)}
                            className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                      <div className="mt-2.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                          <span>
                            {l.purchasedCount}/{l.totalItems} đã mua
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <Progress
                          value={pct}
                          size="sm"
                          variant={done ? "success" : "default"}
                          aria-label={`Tiến độ ${l.title}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Active list detail */}
        <Card className="lg:col-span-8">
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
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
                {/* Add item form */}
                <form
                  onSubmit={handleAddItem}
                  className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
                >
                  <Input
                    className="sm:col-span-4"
                    aria-label="Tên thực phẩm"
                    placeholder="Tên thực phẩm (vd: Cà chua)..."
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    required
                  />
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
                          <h4 className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">
                            {categoryName}
                          </h4>
                          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                            {catItems.filter((i) => i.isPurchased).length}/{catItems.length}
                          </span>
                        </div>
                        <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-card">
                          {catItems.map((item) => (
                            <li
                              key={item.id}
                              className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 transition-colors sm:flex-nowrap ${
                                item.isPurchased
                                  ? "bg-surface-sunken/45"
                                  : "hover:bg-surface-sunken/30"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => togglePurchased(item)}
                                className="flex min-w-[160px] flex-1 cursor-pointer items-center gap-3 text-left outline-none"
                                aria-label={
                                  item.isPurchased
                                    ? `Bỏ đánh dấu đã mua ${item.itemName}`
                                    : `Đánh dấu đã mua ${item.itemName}`
                                }
                              >
                                {item.isPurchased ? (
                                  <CheckCircle2 className="size-5 shrink-0 text-success" />
                                ) : (
                                  <Circle className="size-5 shrink-0 text-muted-foreground/70" />
                                )}
                                <div className="min-w-0">
                                  <p
                                    className={`truncate text-sm font-medium ${
                                      item.isPurchased
                                        ? "text-muted-foreground line-through"
                                        : "text-foreground"
                                    }`}
                                  >
                                    {item.itemName}
                                  </p>
                                  <p className="text-xs text-muted-foreground tabular-nums">
                                    {formatQuantity(item.quantity)} {item.unitLabel}
                                    {item.note ? ` · ${item.note}` : ""}
                                  </p>
                                </div>
                              </button>

                              <div className="ml-auto flex shrink-0 items-center gap-2">
                                {members.length > 0 && !item.movedToFridge && (
                                  <Select
                                    value={item.assignedTo ?? "__none__"}
                                    items={[
                                      { value: "__none__", label: "Chưa giao" },
                                      ...members.map((m) => ({
                                        value: m.userId,
                                        label: m.fullName,
                                      })),
                                    ]}
                                    onValueChange={(val) =>
                                      assignItem(item.id, !val || val === "__none__" ? null : val)
                                    }
                                  >
                                    <SelectTrigger
                                      uiSize="sm"
                                      className="w-32"
                                      aria-label={`Phân công người mua cho ${item.itemName}`}
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="__none__">Chưa giao</SelectItem>
                                      {members.map((m) => (
                                        <SelectItem key={m.userId} value={m.userId}>
                                          {m.fullName}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                )}
                                {item.movedToFridge && <Badge variant="success">Đã vào tủ</Badge>}
                                {!item.movedToFridge && (
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Sửa ${item.itemName}`}
                                    title="Chỉnh sửa mặt hàng"
                                    onClick={() => openEditItem(item)}
                                    className="text-muted-foreground hover:bg-secondary hover:text-foreground"
                                  >
                                    <Pencil className="size-3.5" />
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Xóa ${item.itemName}`}
                                  title="Xóa mặt hàng"
                                  onClick={() => deleteItem(item)}
                                  className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </li>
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

      {/* Dialog: Xác nhận chuyển vào tủ lạnh kèm hạn dùng & vị trí */}
      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="flex max-h-[82dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Chuyển thực phẩm vào tủ lạnh</DialogTitle>
            <DialogDescription>
              Kiểm tra nhanh ngày hết hạn và vị trí lưu trữ trước khi nhập kho.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={confirmMoveToFridge} className="space-y-3">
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
                <Button type="button" variant="outline" onClick={() => setMoveOpen(false)}>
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

      {/* Dialog: Sửa danh sách mua sắm */}
      <Dialog
        open={editListTarget !== null}
        onOpenChange={(open) => !open && setEditListTarget(null)}
      >
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa danh sách mua sắm</DialogTitle>
            <DialogDescription>Cập nhật tên hoặc chu kỳ mua sắm.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditList} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-list-title">Tên danh sách</Label>
                <Input
                  id="edit-list-title"
                  value={editListTitle}
                  onChange={(e) => setEditListTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-list-period">Chu kỳ</Label>
                <Select
                  value={editListPeriod}
                  items={{
                    daily: "Theo ngày",
                    weekly: "Theo tuần",
                  }}
                  onValueChange={(val) => {
                    if (val) setEditListPeriod(val as "daily" | "weekly");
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
                <Button type="button" variant="outline" onClick={() => setEditListTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingList}>
                  {savingList ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Sửa mặt hàng mua sắm */}
      <Dialog
        open={editItemTarget !== null}
        onOpenChange={(open) => !open && setEditItemTarget(null)}
      >
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa mặt hàng</DialogTitle>
            <DialogDescription>Chỉnh sửa tên, số lượng hoặc ghi chú khi đi chợ.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditItem} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-name">Tên thực phẩm</Label>
                <Input
                  id="edit-item-name"
                  value={editItemName}
                  onChange={(e) => setEditItemName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-qty">Số lượng ({editItemTarget?.unitLabel ?? ""})</Label>
                <Input
                  id="edit-item-qty"
                  type="number"
                  step="any"
                  min="0.01"
                  value={editItemQty}
                  onChange={(e) => setEditItemQty(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-item-note">Ghi chú (tùy chọn)</Label>
                <Input
                  id="edit-item-note"
                  value={editItemNote}
                  onChange={(e) => setEditItemNote(e.target.value)}
                  placeholder="Vd: Chọn quả chín vừa, ít mỡ..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditItemTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingItem}>
                  {savingItem ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: Xác nhận xóa danh sách */}
      <AlertDialog
        open={deleteListTarget !== null}
        onOpenChange={(open) => !open && setDeleteListTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa danh sách mua sắm?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa &ldquo;{deleteListTarget?.title}&rdquo; và toàn bộ mặt hàng bên
              trong?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteList}>Xóa danh sách</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
