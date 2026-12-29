"use client";

import { Lock, MoreHorizontal, Pencil, Plus, Share2, ShoppingBasket, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatDateVN } from "@/lib/utils";
import type { ShoppingListSummary } from "./types";

interface ShoppingListItemsProps {
  lists: ShoppingListSummary[];
  selectedId: string | null;
  loadingLists: boolean;
  canManageList: (list: ShoppingListSummary) => boolean;
  onSelectList: (id: string) => void;
  onEditList: (list: ShoppingListSummary) => void;
  onToggleShare: (list: ShoppingListSummary) => void;
  onDeleteList: (list: ShoppingListSummary) => void;
  onOpenCreate: () => void;
}

export function ShoppingListItems({
  lists,
  selectedId,
  loadingLists,
  canManageList,
  onSelectList,
  onEditList,
  onToggleShare,
  onDeleteList,
  onOpenCreate,
}: ShoppingListItemsProps) {
  if (loadingLists) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-17 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (lists.length === 0) {
    return (
      <EmptyState
        compact
        icon={ShoppingBasket}
        title="Chưa có danh sách nào"
        description="Tạo danh sách đầu tiên để bắt đầu lên món đi chợ."
        action={
          <Button size="sm" onClick={onOpenCreate}>
            <Plus className="size-4" />
            Tạo danh sách
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-1">
      {lists.map((l) => {
        const pct = l.totalItems > 0 ? Math.round((l.purchasedCount / l.totalItems) * 100) : 0;
        const active = selectedId === l.id;
        const done = l.totalItems > 0 && l.purchasedCount === l.totalItems;
        const canManage = canManageList(l);

        return (
          <div
            key={l.id}
            className={cn(
              "group relative rounded-xl px-3 py-2.5 transition-colors duration-150",
              active
                ? "bg-secondary/80 text-foreground ring-1 ring-primary/20"
                : "bg-transparent hover:bg-surface-sunken/75"
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectList(l.id)}
                className="min-w-0 flex-1 cursor-pointer text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                <div className="flex items-center gap-1.5">
                  <p
                    className={cn(
                      "truncate text-sm font-semibold",
                      active ? "text-foreground" : "text-foreground/90"
                    )}
                  >
                    {l.title}
                  </p>
                  {l.isShared ? (
                    <Share2
                      className="size-3 shrink-0 text-success"
                      aria-label="Đang chia sẻ nhóm"
                    />
                  ) : (
                    <Lock
                      className="size-3 shrink-0 text-muted-foreground/75"
                      aria-label="Riêng tư"
                    />
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {l.periodType === "weekly" ? "Tuần" : "Ngày"} · {formatDateVN(l.targetDate)}
                </p>
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Tùy chọn cho ${l.title}`}
                      className={cn(
                        "shrink-0 text-muted-foreground hover:bg-background/80 hover:text-foreground",
                        active ? "opacity-100" : "opacity-70 group-hover:opacity-100"
                      )}
                    />
                  }
                >
                  <MoreHorizontal className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => onEditList(l)}>
                    <Pencil />
                    <span>Sửa tên & chu kỳ</span>
                  </DropdownMenuItem>
                  {canManage && (
                    <>
                      <DropdownMenuItem onClick={() => onToggleShare(l)}>
                        {l.isShared ? <Lock /> : <Share2 />}
                        <span>{l.isShared ? "Chuyển sang riêng tư" : "Chia sẻ cả nhà"}</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => onDeleteList(l)}>
                        <Trash2 />
                        <span>Xóa danh sách</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="mt-2 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>
                  {l.purchasedCount}/{l.totalItems} đã mua
                </span>
                <span className={cn(done && "font-semibold text-success")}>{pct}%</span>
              </div>
              <Progress
                value={pct}
                size="sm"
                variant={done ? "success" : "default"}
                aria-label={`Tiến độ ${l.title}`}
                trackClassName={active ? "bg-background/70" : undefined}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface ShoppingListSidebarProps extends ShoppingListItemsProps {
  className?: string;
}

export function ShoppingListSidebar({
  className,
  lists,
  onOpenCreate,
  ...rest
}: ShoppingListSidebarProps) {
  return (
    <Card className={cn("h-fit lg:col-span-4", className)}>
      <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle className="text-[15px]">Các danh sách</CardTitle>
          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-surface-sunken px-1.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
            {lists.length}
          </span>
        </div>
        <Button size="sm" variant="secondary" onClick={onOpenCreate}>
          <Plus className="size-3.5" />
          Mới
        </Button>
      </CardHeader>
      <CardContent className="pt-0">
        <ShoppingListItems lists={lists} onOpenCreate={onOpenCreate} {...rest} />
      </CardContent>
    </Card>
  );
}
