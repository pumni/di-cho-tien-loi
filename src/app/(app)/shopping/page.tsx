"use client";

import {
  ChevronDown,
  ChevronRight,
  Lock,
  MoreHorizontal,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Share2,
  ShoppingBasket,
  ShoppingCart,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CreateShoppingListDialog,
  DeleteShoppingListDialog,
  EditShoppingItemDialog,
  EditShoppingListDialog,
  MoveToFridgeDialog,
} from "@/components/shopping/shopping-dialogs";
import { ShoppingItemRow } from "@/components/shopping/shopping-item-row";
import {
  ShoppingListItems,
  ShoppingListSidebar,
} from "@/components/shopping/shopping-list-sidebar";
import type {
  CurrentShoppingUser,
  FamilyMember,
  MoveDraft,
  ShoppingCatalogIngredient,
  ShoppingCategory,
  ShoppingFilterMode,
  ShoppingItem,
  ShoppingListSummary,
  ShoppingUnit,
} from "@/components/shopping/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { suggestStorageLocation } from "@/lib/catalog";
import { addDaysISO, cn, formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export default function ShoppingPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<CurrentShoppingUser | null>(null);
  const [lists, setLists] = useState<ShoppingListSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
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
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Filter & view states
  const [filterMode, setFilterMode] = useState<ShoppingFilterMode>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [purchasedExpanded, setPurchasedExpanded] = useState(true);

  // Create list dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newListTitle, setNewListTitle] = useState("");
  const [newListPeriod, setNewListPeriod] = useState<"daily" | "weekly">("weekly");
  const [newListDate, setNewListDate] = useState(() => formatDateISO(new Date()));
  const [newListShared, setNewListShared] = useState(true);
  const [creatingList, setCreatingList] = useState(false);

  // Quick-add item form + autocomplete
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemCatId, setItemCatId] = useState("");
  const [itemUnitId, setItemUnitId] = useState("");
  const [itemNote, setItemNote] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [addingItem, setAddingItem] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const itemNameInputRef = useRef<HTMLInputElement>(null);

  // Edit / Delete list dialogs
  const [deleteListTarget, setDeleteListTarget] = useState<ShoppingListSummary | null>(null);
  const [deletingList, setDeletingList] = useState(false);
  const [editListTarget, setEditListTarget] = useState<ShoppingListSummary | null>(null);
  const [editListTitle, setEditListTitle] = useState("");
  const [editListPeriod, setEditListPeriod] = useState<"daily" | "weekly">("weekly");
  const [savingList, setSavingList] = useState(false);

  // Edit item dialog
  const [editItemTarget, setEditItemTarget] = useState<ShoppingItem | null>(null);
  const [editItemName, setEditItemName] = useState("");
  const [editItemQty, setEditItemQty] = useState("1");
  const [editItemUnitId, setEditItemUnitId] = useState("");
  const [editItemCatId, setEditItemCatId] = useState("");
  const [editItemNote, setEditItemNote] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // Move to fridge dialog
  const [moveOpen, setMoveOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveDrafts, setMoveDrafts] = useState<MoveDraft[]>([]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const selectList = useCallback((id: string | null) => {
    setSelectedId(id);
    setMobileSheetOpen(false);
    setSearchQuery("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("listId", id);
      else url.searchParams.delete("listId");
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    }
  }, []);

  const canManageList = useCallback(
    (list: ShoppingListSummary) => {
      if (!currentUser) return false;
      if (currentUser.role === "admin" || currentUser.householdRole === "owner") return true;
      return Boolean(list.createdBy && list.createdBy === currentUser.userId);
    },
    [currentUser]
  );

  const loadBootstrap = useCallback(async () => {
    const [catRes, famRes, meRes] = await Promise.all([
      fetch("/api/catalog"),
      fetch("/api/family"),
      fetch("/api/auth/me"),
    ]);

    if (catRes.ok) {
      const json = await catRes.json();
      const loadedCategories: ShoppingCategory[] = json.data.categories ?? [];
      const loadedUnits: ShoppingUnit[] = json.data.units ?? [];
      setCategories(loadedCategories);
      setUnits(loadedUnits);
      setCatalogIngredients(json.data.ingredients ?? []);
      if (loadedCategories.length > 0) {
        setItemCatId((prev) => prev || loadedCategories[0].id);
      }
      if (loadedUnits.length > 0) {
        setItemUnitId((prev) => prev || loadedUnits[0].id);
      }
    }

    if (famRes.ok) {
      const famJson = await famRes.json();
      setMembers(famJson.data?.members ?? []);
    }

    if (meRes.ok) {
      const meJson = await meRes.json();
      if (meJson.data) {
        setCurrentUser({
          userId: meJson.data.userId,
          role: meJson.data.role,
          householdRole: meJson.data.householdRole ?? null,
        });
      }
    }
  }, []);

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
      if (selectedIdRef.current !== id) return;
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
    void loadBootstrap();
    void loadLists();
  }, [loadBootstrap, loadLists]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId, true);
    else setItems([]);
  }, [selectedId, loadDetail]);

  // Keep a single stable SSE connection across list switches
  useEffect(() => {
    const source = new EventSource("/api/shopping-lists/events");
    source.onopen = () => setSseConnected(true);
    source.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data) as { type?: string; listId?: string };
        void loadLists();
        const currentId = selectedIdRef.current;
        if (currentId && (!data.listId || data.listId === currentId)) {
          void loadDetail(currentId, false);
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
  }, [loadDetail, loadLists]);

  // Fallback polling when SSE is disconnected
  useEffect(() => {
    if (sseConnected) return;
    const timer = setInterval(() => {
      void loadLists();
      const currentId = selectedIdRef.current;
      if (currentId) void loadDetail(currentId, false);
    }, 15000);
    return () => clearInterval(timer);
  }, [sseConnected, loadDetail, loadLists]);

  const matchingSuggestions = useMemo(() => {
    const q = normalizeText(itemName);
    if (!q || catalogIngredients.length === 0) return [];
    const exactOrPrefix: ShoppingCatalogIngredient[] = [];
    const contains: ShoppingCatalogIngredient[] = [];
    for (const ing of catalogIngredients) {
      const n = normalizeText(ing.name);
      if (n.startsWith(q)) exactOrPrefix.push(ing);
      else if (n.includes(q)) contains.push(ing);
    }
    return [...exactOrPrefix, ...contains].slice(0, 6);
  }, [itemName, catalogIngredients]);

  function applySuggestion(ing: ShoppingCatalogIngredient) {
    setItemName(ing.name);
    setItemCatId(ing.categoryId);
    setItemUnitId(ing.defaultUnitId);
    setSuggestionsOpen(false);
    setActiveSuggestionIdx(-1);
  }

  function openCreateDialog() {
    setNewListTitle("");
    setNewListPeriod("weekly");
    setNewListDate(formatDateISO(new Date()));
    setNewListShared(true);
    setCreateOpen(true);
  }

  async function handleCreateList(e: React.FormEvent) {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    setCreatingList(true);
    try {
      const res = await fetch("/api/shopping-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newListTitle.trim(),
          periodType: newListPeriod,
          targetDate: newListDate,
          isShared: newListShared,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setCreateOpen(false);
        selectList(json.data.id);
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
    const nextShared = !list.isShared;
    setLists((prev) => prev.map((l) => (l.id === list.id ? { ...l, isShared: nextShared } : l)));
    try {
      const res = await fetch(`/api/shopping-lists/${list.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isShared: nextShared }),
      });
      if (res.ok) {
        toast.success(
          nextShared
            ? `Đã chia sẻ "${list.title}" cho cả nhà.`
            : `Đã chuyển "${list.title}" sang riêng tư.`
        );
        await loadLists();
      } else {
        setLists((prev) =>
          prev.map((l) => (l.id === list.id ? { ...l, isShared: list.isShared } : l))
        );
        const json = await res.json();
        toast.error(json?.error?.message ?? "Không thể thay đổi trạng thái chia sẻ.");
      }
    } catch {
      setLists((prev) =>
        prev.map((l) => (l.id === list.id ? { ...l, isShared: list.isShared } : l))
      );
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
    setEditItemUnitId(item.unitId);
    setEditItemCatId(item.categoryId);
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
          unitId: editItemUnitId,
          categoryId: editItemCatId,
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
    setDeletingList(true);
    try {
      const res = await fetch(`/api/shopping-lists/${deleteListTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        const deletedId = deleteListTarget.id;
        const deletedTitle = deleteListTarget.title;
        if (selectedId === deletedId) selectList(null);
        setDeleteListTarget(null);
        toast.success(`Đã xóa danh sách "${deletedTitle}".`);
        await loadLists();
      } else {
        const json = await res.json();
        toast.error(json?.error?.message ?? "Không thể xóa danh sách.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setDeletingList(false);
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !itemName.trim()) return;
    setAddingItem(true);
    setSuggestionsOpen(false);
    try {
      const res = await fetch(`/api/shopping-lists/${selectedId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: itemName.trim(),
          quantity: Number(itemQty),
          categoryId: itemCatId,
          unitId: itemUnitId,
          note: itemNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        const addedName = itemName.trim();
        setItemName("");
        setItemQty("1");
        setItemNote("");
        setShowNoteInput(false);
        setActiveSuggestionIdx(-1);
        if (json.data?.merged) {
          toast.success("Đã cộng gộp số lượng", `"${addedName}" đã có sẵn trong danh sách.`);
        } else {
          toast.success("Đã thêm mặt hàng", addedName);
        }
        await Promise.all([loadDetail(selectedId), loadLists()]);
        router.refresh();
        itemNameInputRef.current?.focus();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm mặt hàng.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setAddingItem(false);
    }
  }

  async function togglePurchased(item: ShoppingItem) {
    if (!selectedId || item.movedToFridge) return;
    const nextValue = !item.isPurchased;
    const prevItems = items;
    const prevLists = lists;

    // Optimistic update for snappy grocery checklist feel
    setItems((curr) => curr.map((i) => (i.id === item.id ? { ...i, isPurchased: nextValue } : i)));
    setLists((curr) =>
      curr.map((l) =>
        l.id === selectedId
          ? {
              ...l,
              purchasedCount: Math.max(0, l.purchasedCount + (nextValue ? 1 : -1)),
            }
          : l
      )
    );

    try {
      const res = await fetch(`/api/shopping-lists/${selectedId}/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPurchased: nextValue }),
      });
      if (!res.ok) {
        setItems(prevItems);
        setLists(prevLists);
        const json = await res.json();
        toast.error(json?.error?.message ?? "Không thể cập nhật trạng thái.");
        return;
      }
      router.refresh();
    } catch {
      setItems(prevItems);
      setLists(prevLists);
      toast.error("Không thể kết nối máy chủ.");
    }
  }

  async function assignItem(itemId: string, assignedTo: string | null) {
    if (!selectedId) return;
    const prevItems = items;
    const assignedMember = assignedTo ? members.find((m) => m.userId === assignedTo) : null;

    setItems((curr) =>
      curr.map((i) =>
        i.id === itemId
          ? {
              ...i,
              assignedTo,
              assignedToName: assignedMember?.fullName ?? null,
            }
          : i
      )
    );

    try {
      const res = await fetch(`/api/shopping-lists/${selectedId}/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedTo }),
      });
      if (res.ok) {
        toast.success(
          assignedMember
            ? `Đã giao cho ${assignedMember.fullName.replace(/\s*\([^)]*\)\s*$/, "").trim()}.`
            : "Đã bỏ phân công người mua."
        );
      } else {
        setItems(prevItems);
        toast.error("Không thể phân công người mua.");
      }
    } catch {
      setItems(prevItems);
      toast.error("Không thể kết nối máy chủ.");
    }
  }

  async function deleteItem(item: ShoppingItem) {
    if (!selectedId) return;
    const prevItems = items;
    const prevLists = lists;

    setItems((curr) => curr.filter((i) => i.id !== item.id));
    setLists((curr) =>
      curr.map((l) =>
        l.id === selectedId
          ? {
              ...l,
              totalItems: Math.max(0, l.totalItems - 1),
              purchasedCount: Math.max(0, l.purchasedCount - (item.isPurchased ? 1 : 0)),
            }
          : l
      )
    );

    try {
      const res = await fetch(`/api/shopping-lists/${selectedId}/items/${item.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`Đã xóa "${item.itemName}".`);
        router.refresh();
      } else {
        setItems(prevItems);
        setLists(prevLists);
        toast.error("Không thể xóa mặt hàng.");
      }
    } catch {
      setItems(prevItems);
      setLists(prevLists);
      toast.error("Không thể kết nối máy chủ.");
    }
  }

  function openMoveDialog() {
    const today = formatDateISO(new Date());
    const ready = items.filter((i) => i.isPurchased && !i.movedToFridge);
    setMoveDrafts(
      ready.map((i) => ({
        itemId: i.id,
        itemName: i.itemName,
        quantity: i.quantity,
        unitLabel: i.unitLabel,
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

  const activeList = lists.find((l) => l.id === selectedId) ?? null;
  const activePurchasedCount = useMemo(() => items.filter((i) => i.isPurchased).length, [items]);
  const activeRemainingCount = items.length - activePurchasedCount;
  const readyToMoveCount = useMemo(
    () => items.filter((i) => i.isPurchased && !i.movedToFridge).length,
    [items]
  );
  const myAssignedCount = useMemo(
    () => (currentUser ? items.filter((i) => i.assignedTo === currentUser.userId).length : 0),
    [items, currentUser]
  );
  const activeProgress =
    items.length > 0 ? Math.round((activePurchasedCount / items.length) * 100) : 0;

  const filteredItems = useMemo(() => {
    const q = normalizeText(searchQuery);
    return items.filter((item) => {
      if (filterMode === "remaining" && item.isPurchased) return false;
      if (filterMode === "purchased" && !item.isPurchased) return false;
      if (filterMode === "ready" && (!item.isPurchased || item.movedToFridge)) return false;
      if (filterMode === "mine" && item.assignedTo !== currentUser?.userId) return false;
      if (q) {
        const hay = normalizeText(`${item.itemName} ${item.categoryName} ${item.note ?? ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterMode, searchQuery, currentUser]);

  // Split remaining items (grouped by category) vs completed items when in "all" view
  const shouldSplitCompleted = filterMode === "all" && activePurchasedCount > 0;
  const remainingGrouped = useMemo(() => {
    const source = shouldSplitCompleted
      ? filteredItems.filter((i) => !i.isPurchased)
      : filteredItems;
    return source.reduce<Record<string, ShoppingItem[]>>((acc, item) => {
      const group = acc[item.categoryName] ?? [];
      group.push(item);
      acc[item.categoryName] = group;
      return acc;
    }, {});
  }, [filteredItems, shouldSplitCompleted]);

  const completedInView = useMemo(
    () => (shouldSplitCompleted ? filteredItems.filter((i) => i.isPurchased) : []),
    [filteredItems, shouldSplitCompleted]
  );

  const filterChips = useMemo(() => {
    const chips: { key: ShoppingFilterMode; label: string; count: number }[] = [
      { key: "all", label: "Tất cả", count: items.length },
      { key: "remaining", label: "Cần mua", count: activeRemainingCount },
      { key: "purchased", label: "Đã mua", count: activePurchasedCount },
    ];
    if (readyToMoveCount > 0) {
      chips.push({ key: "ready", label: "Chờ nhập tủ", count: readyToMoveCount });
    }
    if (members.length > 1 && myAssignedCount > 0) {
      chips.push({ key: "mine", label: "Của tôi", count: myAssignedCount });
    }
    return chips;
  }, [
    items.length,
    activeRemainingCount,
    activePurchasedCount,
    readyToMoveCount,
    members.length,
    myAssignedCount,
  ]);

  const activeListCanManage = activeList ? canManageList(activeList) : false;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Danh sách mua sắm"
        description="Lập danh sách theo ngày hoặc tuần, chia sẻ cùng cả nhà và chuyển đồ đã mua vào tủ lạnh."
        action={
          syncTime && activeList ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-card px-3 py-1 text-xs text-muted-foreground shadow-soft">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 rounded-full",
                  sseConnected ? "animate-pulse bg-success" : "bg-primary"
                )}
              />
              {sseConnected ? "Trực tiếp" : "Tự đồng bộ"} · {syncTime}
            </span>
          ) : undefined
        }
      />

      {/* Mobile list switcher bar */}
      <div className="flex items-center gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left shadow-soft transition-colors hover:bg-surface-sunken/60"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {activeList ? activeList.title : `Chọn danh sách (${lists.length})`}
            </p>
            {activeList && (
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {activePurchasedCount}/{items.length} đã mua · {activeProgress}%
              </p>
            )}
          </div>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
        <Button size="default" onClick={openCreateDialog} className="shrink-0">
          <Plus className="size-4" />
          Mới
        </Button>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {listsPanelOpen && (
          <ShoppingListSidebar
            className="hidden lg:flex"
            lists={lists}
            selectedId={selectedId}
            loadingLists={loadingLists}
            canManageList={canManageList}
            onSelectList={selectList}
            onEditList={openEditList}
            onToggleShare={toggleShare}
            onDeleteList={(l) => setDeleteListTarget(l)}
            onOpenCreate={openCreateDialog}
          />
        )}

        <Card className={cn("h-fit", listsPanelOpen ? "lg:col-span-8" : "lg:col-span-12")}>
          <CardHeader className="space-y-3.5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setListsPanelOpen((v) => !v)}
                  aria-label={
                    listsPanelOpen ? "Ẩn cột danh sách để mở rộng" : "Hiện cột danh sách mua sắm"
                  }
                  title={listsPanelOpen ? "Thu gọn cột danh sách" : "Hiện cột danh sách"}
                  className="-ml-1.5 hidden shrink-0 text-muted-foreground hover:text-foreground lg:inline-flex"
                >
                  {listsPanelOpen ? (
                    <PanelLeftClose className="size-4" />
                  ) : (
                    <PanelLeftOpen className="size-4" />
                  )}
                </Button>

                <div className="min-w-0 flex-1 space-y-1">
                  <CardTitle className="truncate text-lg leading-snug">
                    {activeList?.title ?? "Chi tiết danh sách"}
                  </CardTitle>
                  {activeList && (
                    <CardDescription className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                      <span>
                        {activeList.periodType === "weekly" ? "Danh sách tuần" : "Danh sách ngày"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateVN(activeList.targetDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activePurchasedCount}/{items.length} đã mua
                      </span>
                    </CardDescription>
                  )}
                </div>
              </div>

              {activeList && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {activeListCanManage ? (
                    <Button
                      size="sm"
                      variant={activeList.isShared ? "secondary" : "outline"}
                      onClick={() => toggleShare(activeList)}
                      title={
                        activeList.isShared
                          ? "Đang chia sẻ cả nhà — bấm để chuyển riêng tư"
                          : "Đang riêng tư — bấm để chia sẻ cả nhà"
                      }
                    >
                      {activeList.isShared ? (
                        <>
                          <Share2 className="size-3.5 text-success" />
                          <span>Đang chia sẻ</span>
                        </>
                      ) : (
                        <>
                          <Lock className="size-3.5 text-muted-foreground" />
                          <span>Riêng tư</span>
                        </>
                      )}
                    </Button>
                  ) : (
                    <span className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-secondary/70 px-2.5 text-xs font-medium text-secondary-foreground">
                      <Share2 className="size-3.5 text-success" />
                      Đang chia sẻ
                    </span>
                  )}

                  {readyToMoveCount > 0 && (
                    <Button size="sm" onClick={openMoveDialog} className="hidden sm:inline-flex">
                      <PackagePlus className="size-4" />
                      Chuyển vào tủ ({readyToMoveCount})
                    </Button>
                  )}

                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label="Tùy chọn danh sách hiện tại"
                          className="size-8.5 text-muted-foreground hover:text-foreground"
                        />
                      }
                    >
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => openEditList(activeList)}>
                        <Pencil />
                        <span>Sửa tên & chu kỳ</span>
                      </DropdownMenuItem>
                      {activeListCanManage && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setDeleteListTarget(activeList)}
                          >
                            <Trash2 />
                            <span>Xóa danh sách</span>
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>

            {activeList && items.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>
                    {activeProgress === 100 ? "Hoàn thành toàn bộ!" : "Tiến độ hoàn thành"}
                  </span>
                  <span
                    className={cn(
                      "font-semibold",
                      activeProgress === 100 ? "text-success" : "text-foreground"
                    )}
                  >
                    {activeProgress}%
                  </span>
                </div>
                <Progress
                  value={activeProgress}
                  variant={activeProgress === 100 ? "success" : "default"}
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
                description="Chọn một danh sách có sẵn hoặc tạo danh sách mới để bắt đầu thêm thực phẩm."
                action={
                  <Button size="sm" onClick={openCreateDialog}>
                    <Plus className="size-4" />
                    Tạo danh sách mới
                  </Button>
                }
              />
            ) : (
              <>
                {/* Spacious 2-row quick-add form */}
                <form
                  onSubmit={handleAddItem}
                  className="space-y-2.5 rounded-xl bg-surface-sunken/65 p-3"
                >
                  <div className="relative flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <Input
                        ref={itemNameInputRef}
                        aria-label="Tên thực phẩm"
                        placeholder="Thêm thực phẩm (vd: Cà chua, thịt ba chỉ, trứng gà)..."
                        value={itemName}
                        autoComplete="off"
                        onFocus={() => setSuggestionsOpen(true)}
                        onBlur={() => {
                          // Allow click on suggestion item before closing
                          setTimeout(() => setSuggestionsOpen(false), 120);
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItemName(val);
                          setSuggestionsOpen(true);
                          setActiveSuggestionIdx(-1);
                          const matched = catalogIngredients.find(
                            (ing) => ing.name.toLowerCase() === val.trim().toLowerCase()
                          );
                          if (matched) {
                            setItemCatId(matched.categoryId);
                            setItemUnitId(matched.defaultUnitId);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (!suggestionsOpen || matchingSuggestions.length === 0) return;
                          if (e.key === "ArrowDown") {
                            e.preventDefault();
                            setActiveSuggestionIdx((prev) =>
                              prev < matchingSuggestions.length - 1 ? prev + 1 : 0
                            );
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            setActiveSuggestionIdx((prev) =>
                              prev > 0 ? prev - 1 : matchingSuggestions.length - 1
                            );
                          } else if (e.key === "Enter" && activeSuggestionIdx >= 0) {
                            e.preventDefault();
                            applySuggestion(matchingSuggestions[activeSuggestionIdx]);
                          } else if (e.key === "Escape") {
                            setSuggestionsOpen(false);
                          }
                        }}
                        required
                      />

                      {suggestionsOpen && matchingSuggestions.length > 0 && (
                        <div
                          role="listbox"
                          aria-label="Gợi ý thực phẩm"
                          className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-border-subtle bg-popover p-1 shadow-elevated"
                        >
                          {matchingSuggestions.map((ing, idx) => {
                            const catName = categories.find((c) => c.id === ing.categoryId)?.name;
                            const unitLabel = units.find((u) => u.id === ing.defaultUnitId)?.label;
                            return (
                              <button
                                key={ing.id}
                                type="button"
                                role="option"
                                aria-selected={idx === activeSuggestionIdx}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  applySuggestion(ing);
                                }}
                                className={cn(
                                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                                  idx === activeSuggestionIdx
                                    ? "bg-accent text-accent-foreground"
                                    : "text-popover-foreground hover:bg-surface-sunken"
                                )}
                              >
                                <span className="truncate font-medium">{ing.name}</span>
                                <span className="shrink-0 text-[11px] text-muted-foreground">
                                  {[catName, unitLabel].filter(Boolean).join(" · ")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <Button
                      type="button"
                      variant={showNoteInput || itemNote ? "secondary" : "ghost"}
                      size="icon"
                      onClick={() => setShowNoteInput((v) => !v)}
                      aria-label="Thêm ghi chú cho mặt hàng"
                      aria-pressed={showNoteInput}
                      title="Ghi chú khi đi chợ"
                      className="size-9.5 shrink-0 text-muted-foreground hover:text-foreground"
                    >
                      <StickyNote className="size-4" />
                    </Button>
                  </div>

                  {showNoteInput && (
                    <Input
                      aria-label="Ghi chú mặt hàng"
                      placeholder="Ghi chú tùy chọn (vd: chọn quả chín vừa, ít mỡ)..."
                      value={itemNote}
                      onChange={(e) => setItemNote(e.target.value)}
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <Input
                      className="w-20 shrink-0 tabular-nums"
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
                      <SelectTrigger
                        className="min-w-26 flex-1 sm:w-28 sm:flex-none"
                        aria-label="Đơn vị"
                      >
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
                    <Select
                      value={itemCatId}
                      items={categories.map((c) => ({ value: c.id, label: c.name }))}
                      onValueChange={(val) => {
                        if (val) setItemCatId(val);
                      }}
                    >
                      <SelectTrigger className="min-w-36 flex-1" aria-label="Danh mục">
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
                    <Button type="submit" disabled={addingItem} className="shrink-0">
                      <Plus className="size-4" />
                      {addingItem ? "Đang thêm..." : "Thêm"}
                    </Button>
                  </div>
                </form>

                {/* Filter & search toolbar */}
                {items.length > 0 && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div
                      role="tablist"
                      aria-label="Lọc mặt hàng"
                      className="flex flex-wrap items-center gap-1 rounded-xl bg-surface-sunken/70 p-1"
                    >
                      {filterChips.map((chip) => {
                        const active = filterMode === chip.key;
                        return (
                          <button
                            key={chip.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setFilterMode(chip.key)}
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                              active
                                ? "bg-card text-foreground shadow-soft"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <span>{chip.label}</span>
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

                    {items.length >= 4 && (
                      <div className="relative w-full sm:w-48">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          className="h-8.5 rounded-lg pl-8 text-xs"
                          aria-label="Tìm mặt hàng trong danh sách"
                          placeholder="Tìm món..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {loadingDetail ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-14 w-full rounded-xl" />
                    ))}
                  </div>
                ) : items.length === 0 ? (
                  <EmptyState
                    compact
                    icon={ShoppingBasket}
                    title="Danh sách này đang trống"
                    description="Nhập tên thực phẩm ở thanh phía trên để bắt đầu lên danh sách đi chợ."
                  />
                ) : filteredItems.length === 0 ? (
                  <EmptyState
                    compact
                    icon={ShoppingBasket}
                    title="Không có mặt hàng khớp bộ lọc"
                    description="Thử chuyển sang mục Tất cả hoặc xóa từ khóa tìm kiếm."
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setFilterMode("all");
                          setSearchQuery("");
                        }}
                      >
                        Xem tất cả
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {Object.entries(remainingGrouped).map(([categoryName, catItems]) => (
                      <div key={categoryName} className="space-y-1.5">
                        <div className="flex items-center justify-between px-1">
                          <h4 className="text-xs font-semibold text-muted-foreground">
                            {categoryName}
                          </h4>
                          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                            {catItems.length}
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

                    {shouldSplitCompleted && completedInView.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setPurchasedExpanded((v) => !v)}
                          aria-expanded={purchasedExpanded}
                          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-1 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <span className="inline-flex items-center gap-1">
                            {purchasedExpanded ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                            Đã mua / Đã vào tủ
                          </span>
                          <span className="tabular-nums">{completedInView.length}</span>
                        </button>

                        {purchasedExpanded && (
                          <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-sunken/25">
                            {completedInView.map((item) => (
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
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Mobile sticky action bar only (desktop uses header button so there is no duplication) */}
      {activeList && readyToMoveCount > 0 && (
        <div className="sticky bottom-22 z-20 flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-card/95 px-4 py-3 shadow-elevated backdrop-blur-sm sm:hidden">
          <p className="text-xs font-medium text-foreground">
            <span className="font-semibold text-primary tabular-nums">{readyToMoveCount}</span> món
            sẵn sàng nhập kho
          </p>
          <Button size="sm" onClick={openMoveDialog} className="shrink-0">
            <PackagePlus className="size-4" />
            Chuyển vào tủ
          </Button>
        </div>
      )}

      {/* Mobile list picker sheet */}
      <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Danh sách mua sắm ({lists.length})</SheetTitle>
            <SheetDescription>Chọn danh sách bạn muốn xem khi đi chợ.</SheetDescription>
          </SheetHeader>
          <SheetBody className="pb-safe">
            <ShoppingListItems
              lists={lists}
              selectedId={selectedId}
              loadingLists={loadingLists}
              canManageList={canManageList}
              onSelectList={selectList}
              onEditList={(l) => {
                setMobileSheetOpen(false);
                openEditList(l);
              }}
              onToggleShare={toggleShare}
              onDeleteList={(l) => {
                setMobileSheetOpen(false);
                setDeleteListTarget(l);
              }}
              onOpenCreate={() => {
                setMobileSheetOpen(false);
                openCreateDialog();
              }}
            />
          </SheetBody>
        </SheetContent>
      </Sheet>

      <CreateShoppingListDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={newListTitle}
        setTitle={setNewListTitle}
        period={newListPeriod}
        setPeriod={setNewListPeriod}
        targetDate={newListDate}
        setTargetDate={setNewListDate}
        isShared={newListShared}
        setIsShared={setNewListShared}
        creating={creatingList}
        onSubmit={handleCreateList}
      />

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
        unitId={editItemUnitId}
        setUnitId={setEditItemUnitId}
        categoryId={editItemCatId}
        setCategoryId={setEditItemCatId}
        note={editItemNote}
        setNote={setEditItemNote}
        categories={categories}
        units={units}
        saving={savingItem}
        onSubmit={saveEditItem}
      />

      <DeleteShoppingListDialog
        target={deleteListTarget}
        deleting={deletingList}
        onClose={() => setDeleteListTarget(null)}
        onConfirm={confirmDeleteList}
      />
    </div>
  );
}
