"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  PackagePlus,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input, Select } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { addDaysISO, formatDateISO, formatQuantity } from "@/lib/utils";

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
  const [message, setMessage] = useState<string | null>(null);

  const [newListTitle, setNewListTitle] = useState("");
  const [newListPeriod, setNewListPeriod] = useState<"daily" | "weekly">("weekly");

  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemCatId, setItemCatId] = useState("");
  const [itemUnitId, setItemUnitId] = useState("");

  // Dialog states
  const [deleteListTarget, setDeleteListTarget] = useState<ShoppingListSummary | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveDrafts, setMoveDrafts] = useState<MoveDraft[]>([]);

  const loadCatalog = useCallback(async () => {
    const [catRes, famRes] = await Promise.all([
      fetch("/api/catalog"),
      fetch("/api/family"),
    ]);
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
    const res = await fetch("/api/shopping-lists");
    if (!res.ok) return;
    const json = await res.json();
    setLists(json.data);
    if (!selectedId && json.data.length > 0) {
      setSelectedId(json.data[0].id);
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/shopping-lists/${id}`);
    if (!res.ok) return;
    const json = await res.json();
    setItems(json.data.items);
  }, []);

  useEffect(() => {
    loadCatalog();
    loadLists();
  }, [loadCatalog, loadLists]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setItems([]);
  }, [selectedId, loadDetail]);

  // Auto-refresh nhẹ để đồng bộ nhóm gia đình
  useEffect(() => {
    if (!selectedId) return;
    const timer = setInterval(() => {
      loadDetail(selectedId);
    }, 15000);
    return () => clearInterval(timer);
  }, [selectedId, loadDetail]);

  async function handleCreateList(e: React.FormEvent) {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    const res = await fetch("/api/shopping-lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newListTitle, periodType: newListPeriod }),
    });
    if (res.ok) {
      const json = await res.json();
      setNewListTitle("");
      setSelectedId(json.data.id);
      await loadLists();
    }
  }

  async function toggleShare(list: ShoppingListSummary) {
    const res = await fetch(`/api/shopping-lists/${list.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isShared: !list.isShared }),
    });
    if (res.ok) {
      setMessage(
        !list.isShared
          ? `Đã bật chia sẻ nhóm cho "${list.title}".`
          : `Đã chuyển "${list.title}" sang riêng tư.`
      );
      await loadLists();
    }
  }

  async function confirmDeleteList() {
    if (!deleteListTarget) return;
    const res = await fetch(`/api/shopping-lists/${deleteListTarget.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (selectedId === deleteListTarget.id) setSelectedId(null);
      setMessage(`Đã xóa danh sách "${deleteListTarget.title}".`);
      setDeleteListTarget(null);
      await loadLists();
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !itemName.trim()) return;
    const res = await fetch(`/api/shopping-lists/${selectedId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemName,
        quantity: Number(itemQty),
        categoryId: itemCatId,
        unitId: itemUnitId,
      }),
    });
    if (res.ok) {
      setItemName("");
      setItemQty("1");
      await loadDetail(selectedId);
      await loadLists();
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
      await loadDetail(selectedId);
      await loadLists();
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
      await loadDetail(selectedId);
    }
  }

  async function deleteItem(itemId: string) {
    if (!selectedId) return;
    const res = await fetch(`/api/shopping-lists/${selectedId}/items/${itemId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadDetail(selectedId);
      await loadLists();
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
    setMessage(null);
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
      setMessage(`Đã chuyển ${json.data.movedCount} mặt hàng đã mua vào tủ lạnh.`);
      setMoveOpen(false);
      await loadDetail(selectedId);
      await loadLists();
    } else {
      setMessage(json?.error?.message ?? "Không thể chuyển vào tủ lạnh.");
    }
  }

  const grouped = items.reduce<Record<string, ShoppingItem[]>>((acc, item) => {
    (acc[item.categoryName] ??= []).push(item);
    return acc;
  }, {});

  const readyToMoveCount = items.filter((i) => i.isPurchased && !i.movedToFridge).length;
  const activeList = lists.find((l) => l.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Danh sách mua sắm</h1>
        <p className="text-sm text-muted-foreground">
          Tạo danh sách theo ngày/tuần, chia sẻ nhóm gia đình và chuyển thẳng đồ đã mua vào tủ lạnh.
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: Lists */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Các danh sách</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={handleCreateList} className="space-y-2">
              <Input
                placeholder="Tên danh sách mới..."
                value={newListTitle}
                onChange={(e) => setNewListTitle(e.target.value)}
              />
              <div className="flex gap-2">
                <Select
                  value={newListPeriod}
                  onChange={(e) => setNewListPeriod(e.target.value as "daily" | "weekly")}
                >
                  <option value="daily">Theo ngày</option>
                  <option value="weekly">Theo tuần</option>
                </Select>
                <Button type="submit" size="sm">
                  <Plus className="h-4 w-4" /> Tạo
                </Button>
              </div>
            </form>

            <div className="space-y-1.5 pt-2">
              {lists.map((l) => (
                <div
                  key={l.id}
                  className={`rounded-lg border px-3 py-2.5 transition-colors ${
                    selectedId === l.id
                      ? "border-primary bg-secondary/70"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => setSelectedId(l.id)}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <p className="text-sm font-medium">{l.title}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        <span>
                          {l.periodType === "weekly" ? "Tuần" : "Ngày"} · {l.targetDate}
                        </span>
                        <span>
                          ({l.purchasedCount}/{l.totalItems})
                        </span>
                      </div>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title="Xóa danh sách"
                      onClick={() => setDeleteListTarget(l)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Right: Active list detail */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex-col sm:flex-row sm:items-center sm:justify-between gap-2 space-y-0">
            <div className="flex items-center gap-2">
              <CardTitle>{activeList?.title ?? "Chi tiết mặt hàng"}</CardTitle>
              {activeList && (
                <Badge variant={activeList.isShared ? "success" : "muted"}>
                  {activeList.isShared ? "Đang chia sẻ" : "Riêng tư"}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activeList && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleShare(activeList)}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {activeList.isShared ? "Tắt chia sẻ" : "Chia sẻ nhóm"}
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                disabled={readyToMoveCount === 0}
                onClick={openMoveDialog}
              >
                <PackagePlus className="h-4 w-4" />
                Chuyển vào tủ lạnh ({readyToMoveCount})
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedId && (
              <form
                onSubmit={handleAddItem}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg bg-muted/60"
              >
                <Input
                  className="sm:col-span-4"
                  placeholder="Tên thực phẩm..."
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  required
                />
                <Input
                  className="sm:col-span-2"
                  type="number"
                  step="any"
                  min="0.01"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  required
                />
                <Select
                  className="sm:col-span-2"
                  value={itemUnitId}
                  onChange={(e) => setItemUnitId(e.target.value)}
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </Select>
                <Select
                  className="sm:col-span-2"
                  value={itemCatId}
                  onChange={(e) => setItemCatId(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Button type="submit" className="sm:col-span-2">
                  <Plus className="h-4 w-4" /> Thêm
                </Button>
              </form>
            )}

            {Object.keys(grouped).length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                Chưa có mặt hàng nào trong danh sách này.
              </p>
            ) : (
              Object.entries(grouped).map(([categoryName, catItems]) => (
                <div key={categoryName} className="space-y-1.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {categoryName}
                  </h4>
                  <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                    {catItems.map((item) => (
                      <li
                        key={item.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-3"
                      >
                        <button
                          onClick={() => togglePurchased(item)}
                          className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
                        >
                          {item.isPurchased ? (
                            <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                          ) : (
                            <Circle className="h-5 w-5 text-muted-foreground shrink-0" />
                          )}
                          <div>
                            <p
                              className={`text-sm font-medium ${
                                item.isPurchased ? "line-through text-muted-foreground" : ""
                              }`}
                            >
                              {item.itemName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatQuantity(item.quantity)} {item.unitLabel}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          {members.length > 0 && !item.movedToFridge && (
                            <Select
                              className="h-7 w-28 text-xs px-2"
                              aria-label="Phân công người mua"
                              value={item.assignedTo ?? ""}
                              onChange={(e) =>
                                assignItem(item.id, e.target.value || null)
                              }
                            >
                              <option value="">Chưa giao</option>
                              {members.map((m) => (
                                <option key={m.userId} value={m.userId}>
                                  {m.fullName}
                                </option>
                              ))}
                            </Select>
                          )}
                          {item.movedToFridge && <Badge variant="success">Đã vào tủ</Badge>}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteItem(item.id)}
                          >
                            <Trash2 className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dialog: Xác nhận chuyển vào tủ lạnh kèm hạn dùng & vị trí */}
      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Chuyển thực phẩm vào tủ lạnh</DialogTitle>
            <DialogDescription>
              Kiểm tra nhanh ngày hết hạn và vị trí lưu trữ trước khi nhập kho.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={confirmMoveToFridge} className="space-y-3">
            {moveDrafts.map((draft, idx) => (
              <div
                key={draft.itemId}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center p-2.5 rounded-lg bg-muted/60"
              >
                <span className="text-sm font-medium truncate">{draft.itemName}</span>
                <Input
                  type="date"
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
                  onChange={(e) => {
                    const val = e.target.value as "cooler" | "freezer" | "pantry";
                    setMoveDrafts((prev) =>
                      prev.map((d, i) =>
                        i === idx ? { ...d, storageLocation: val } : d
                      )
                    );
                  }}
                >
                  <option value="cooler">Ngăn mát</option>
                  <option value="freezer">Ngăn đông</option>
                  <option value="pantry">Kệ khô</option>
                </Select>
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setMoveOpen(false)}>
                Hủy
              </Button>
              <Button type="submit">Xác nhận nhập kho</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Xác nhận xóa danh sách */}
      <Dialog
        open={deleteListTarget !== null}
        onOpenChange={(open) => !open && setDeleteListTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xóa danh sách mua sắm?</DialogTitle>
            <DialogDescription>
              Bạn chắc chắn muốn xóa &ldquo;{deleteListTarget?.title}&rdquo; và toàn bộ
              mặt hàng bên trong?
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteListTarget(null)}>
              Hủy
            </Button>
            <Button variant="destructive" onClick={confirmDeleteList}>
              Xóa danh sách
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
