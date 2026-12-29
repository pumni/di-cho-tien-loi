"use client";

import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarDays,
  Home,
  Plus,
  Refrigerator,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, formatQuantity } from "@/lib/utils";

interface CommandEntry {
  id: string;
  group: "Điều hướng" | "Thao tác nhanh" | "Trong tủ lạnh" | "Công thức";
  label: string;
  subtitle?: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "default" | "warning" | "primary";
  onSelect: () => void;
}

interface FridgeSnippet {
  id: string;
  itemName: string;
  quantity: string;
  unitLabel: string;
  daysLeft: number;
  expiryState: "expired" | "expiring" | "fresh";
}

interface RecipeSnippet {
  id: string;
  title: string;
  prepMinutes: number;
}

function isEditableElement(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable;
}

export function CommandPalette({ role }: { role: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [shortcutHint, setShortcutHint] = useState("Ctrl K");
  const [fridgeItems, setFridgeItems] = useState<FridgeSnippet[]>([]);
  const [recipes, setRecipes] = useState<RecipeSnippet[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const loadedOnceRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      setShortcutHint("⌘K");
    }
  }, []);

  // Global shortcut: Ctrl+K / Cmd+K
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k"
      ) {
        if (isEditableElement(event.target)) return;
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Load real fridge & recipe items lazily on open
  useEffect(() => {
    if (!open || loadedOnceRef.current) return;
    loadedOnceRef.current = true;
    setLoadingRemote(true);
    Promise.all([
      fetch("/api/fridge")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/recipes")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
    ])
      .then(([fridgeJson, recipeJson]) => {
        setFridgeItems((fridgeJson.data ?? []).slice(0, 30));
        setRecipes((recipeJson.data ?? []).slice(0, 30));
      })
      .finally(() => setLoadingRemote(false));
  }, [open]);

  const navigate = useCallback(
    (href: Route | string) => {
      setOpen(false);
      router.push(href as Route);
    },
    [router]
  );

  const allCommands = useMemo<CommandEntry[]>(() => {
    const navItems: CommandEntry[] = [
      {
        id: "nav-dashboard",
        group: "Điều hướng",
        label: "Tổng quan",
        icon: Home,
        onSelect: () => navigate("/dashboard"),
      },
      {
        id: "nav-shopping",
        group: "Điều hướng",
        label: "Mua sắm",
        keywords: "đi chợ danh sách",
        icon: ShoppingCart,
        onSelect: () => navigate("/shopping"),
      },
      {
        id: "nav-fridge",
        group: "Điều hướng",
        label: "Tủ lạnh & Tồn kho",
        keywords: "hạn dùng ngăn mát đông",
        icon: Refrigerator,
        onSelect: () => navigate("/fridge"),
      },
      {
        id: "nav-meal-plan",
        group: "Điều hướng",
        label: "Thực đơn tuần",
        keywords: "kế hoạch bữa ăn lịch",
        icon: CalendarDays,
        onSelect: () => navigate("/meal-plan"),
      },
      {
        id: "nav-recipes",
        group: "Điều hướng",
        label: "Công thức nấu ăn",
        keywords: "món ăn yêu thích",
        icon: BookOpen,
        onSelect: () => navigate("/recipes"),
      },
      {
        id: "nav-ai",
        group: "Điều hướng",
        label: "Gợi ý món ăn AI",
        keywords: "gemini tự động",
        icon: Sparkles,
        onSelect: () => navigate("/ai-suggest"),
      },
      {
        id: "nav-reports",
        group: "Điều hướng",
        label: "Báo cáo & Thống kê",
        keywords: "lãng phí biểu đồ",
        icon: BarChart3,
        onSelect: () => navigate("/reports"),
      },
      {
        id: "nav-family",
        group: "Điều hướng",
        label: "Gia đình & Thành viên",
        keywords: "mã mời nhóm",
        icon: Users,
        onSelect: () => navigate("/family"),
      },
      {
        id: "nav-settings",
        group: "Điều hướng",
        label: "Cài đặt khẩu vị & dị ứng",
        keywords: "hồ sơ dinh dưỡng",
        icon: Settings,
        onSelect: () => navigate("/settings"),
      },
    ];
    if (role === "admin") {
      navItems.push({
        id: "nav-admin",
        group: "Điều hướng",
        label: "Quản trị hệ thống",
        keywords: "admin người dùng danh mục",
        icon: Shield,
        onSelect: () => navigate("/admin"),
      });
    }

    const actions: CommandEntry[] = [
      {
        id: "act-add-fridge",
        group: "Thao tác nhanh",
        label: "Thêm thực phẩm vào tủ lạnh",
        subtitle: "Mở hộp thoại nhập kho mới",
        keywords: "nhập kho tạo mới",
        icon: Plus,
        tone: "primary",
        onSelect: () => navigate("/fridge?action=add"),
      },
      {
        id: "act-expiring",
        group: "Thao tác nhanh",
        label: "Xem thực phẩm sắp hết hạn (≤ 3 ngày)",
        subtitle: "Lọc nhanh đồ cần ưu tiên nấu",
        keywords: "hết hạn cảnh báo quá hạn",
        icon: AlertTriangle,
        tone: "warning",
        onSelect: () => navigate("/fridge?expiryState=expiring"),
      },
      {
        id: "act-ai-now",
        group: "Thao tác nhanh",
        label: "Gợi ý món từ nguyên liệu có sẵn",
        subtitle: "Phân tích tủ lạnh bằng AI an toàn",
        keywords: "nấu gì hôm nay gemini",
        icon: Sparkles,
        tone: "primary",
        onSelect: () => navigate("/ai-suggest"),
      },
    ];

    const fridgeEntries: CommandEntry[] = fridgeItems.map((item) => ({
      id: `fridge-${item.id}`,
      group: "Trong tủ lạnh",
      label: item.itemName,
      subtitle: `${formatQuantity(item.quantity)} ${item.unitLabel} · ${
        item.daysLeft < 0
          ? `Quá hạn ${Math.abs(item.daysLeft)} ngày`
          : item.daysLeft === 0
            ? "Hết hạn hôm nay"
            : `Còn ${item.daysLeft} ngày`
      }`,
      icon: Refrigerator,
      tone: item.expiryState === "fresh" ? "default" : "warning",
      onSelect: () => navigate(`/fridge?q=${encodeURIComponent(item.itemName)}`),
    }));

    const recipeEntries: CommandEntry[] = recipes.map((r) => ({
      id: `recipe-${r.id}`,
      group: "Công thức",
      label: r.title,
      subtitle: `${r.prepMinutes} phút`,
      icon: BookOpen,
      onSelect: () => navigate(`/recipes?q=${encodeURIComponent(r.title)}`),
    }));

    return [...actions, ...navItems, ...fridgeEntries, ...recipeEntries];
  }, [role, navigate, fridgeItems, recipes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allCommands.filter((c) => c.group === "Thao tác nhanh" || c.group === "Điều hướng");
    }
    return allCommands.filter((item) => {
      const hay =
        `${item.label} ${item.subtitle ?? ""} ${item.keywords ?? ""} ${item.group}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allCommands, query]);

  const grouped = useMemo(() => {
    const order: CommandEntry["group"][] = [
      "Thao tác nhanh",
      "Điều hướng",
      "Trong tủ lạnh",
      "Công thức",
    ];
    return order
      .map((group) => ({ group, items: filtered.filter((i) => i.group === group) }))
      .filter((section) => section.items.length > 0);
  }, [filtered]);

  // Keep active item visible during keyboard navigation
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLButtonElement>(
      `[data-cmd-index="${activeIndex}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (filtered.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      filtered[activeIndex]?.onSelect();
    }
  }

  let runningIndex = -1;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Mở tìm kiếm nhanh"
        className="inline-flex h-8.5 w-52 cursor-pointer items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-sunken/70 px-2.5 text-xs text-muted-foreground transition-colors outline-none hover:border-border hover:bg-surface-sunken hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35 lg:w-64"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Search className="size-3.5 shrink-0" />
          <span className="truncate">Tìm nhanh...</span>
        </span>
        <kbd className="shrink-0 rounded border border-border-subtle bg-card px-1.5 py-0.5 font-sans text-[10px] leading-none font-medium text-muted-foreground">
          {shortcutHint}
        </kbd>
      </button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setActiveIndex(0);
          if (!next) setQuery("");
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="top-[18%] max-w-lg -translate-y-0 overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">Tìm kiếm và điều hướng nhanh</DialogTitle>
          <DialogDescription className="sr-only">
            Gõ để tìm trang, thực phẩm trong tủ lạnh, công thức hoặc thao tác nhanh.
          </DialogDescription>

          <div className="flex items-center gap-2.5 border-b border-border-subtle px-4 py-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              autoFocus
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Tìm trang, thực phẩm trong tủ lạnh, công thức..."
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <kbd className="shrink-0 rounded border border-border-subtle bg-surface-sunken px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground">
              Esc
            </kbd>
          </div>

          <ScrollArea className="max-h-[min(22rem,55dvh)]">
            <div ref={listRef} className="space-y-3 p-2">
              {grouped.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                  {loadingRemote
                    ? "Đang tìm trong tủ lạnh và công thức..."
                    : `Không tìm thấy kết quả cho "${query}".`}
                </div>
              ) : (
                grouped.map((section) => (
                  <div key={section.group} className="space-y-0.5">
                    <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                      {section.group}
                    </p>
                    {section.items.map((item) => {
                      runningIndex += 1;
                      const currentIdx = runningIndex;
                      const active = currentIdx === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-cmd-index={currentIdx}
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                          onClick={item.onSelect}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none",
                            active
                              ? "bg-secondary text-secondary-foreground"
                              : "text-foreground hover:bg-surface-sunken"
                          )}
                        >
                          <Icon
                            className={cn(
                              "size-4 shrink-0",
                              item.tone === "warning"
                                ? "text-warning"
                                : item.tone === "primary" || active
                                  ? "text-primary"
                                  : "text-muted-foreground"
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{item.label}</p>
                            {item.subtitle && (
                              <p className="truncate text-[11px] text-muted-foreground">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>

          <div className="flex items-center justify-between border-t border-border-subtle bg-surface-sunken/40 px-4 py-2 text-[11px] text-muted-foreground">
            <span>↑↓ di chuyển · Enter để mở</span>
            {loadingRemote && <span>Đang đồng bộ kho...</span>}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
