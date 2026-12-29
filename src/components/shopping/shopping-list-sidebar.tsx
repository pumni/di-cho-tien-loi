"use client";

import { Pencil, Plus, Share2, ShoppingBasket, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateVN } from "@/lib/utils";
import type { ShoppingListSummary } from "./types";

interface ShoppingListSidebarProps {
  lists: ShoppingListSummary[];
  selectedId: string | null;
  loadingLists: boolean;
  newListTitle: string;
  setNewListTitle: (v: string) => void;
  newListPeriod: "daily" | "weekly";
  setNewListPeriod: (v: "daily" | "weekly") => void;
  creatingList: boolean;
  onCreateList: (e: React.FormEvent) => void;
  onSelectList: (id: string) => void;
  onEditList: (list: ShoppingListSummary) => void;
  onDeleteList: (list: ShoppingListSummary) => void;
}

export function ShoppingListSidebar({
  lists,
  selectedId,
  loadingLists,
  newListTitle,
  setNewListTitle,
  newListPeriod,
  setNewListPeriod,
  creatingList,
  onCreateList,
  onSelectList,
  onEditList,
  onDeleteList,
}: ShoppingListSidebarProps) {
  return (
    <Card className="h-fit lg:col-span-4">
      <CardHeader>
        <CardTitle>Các danh sách ({lists.length})</CardTitle>
        <CardDescription>Tạo mới hoặc chọn một danh sách để xem chi tiết mặt hàng.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={onCreateList}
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
              items={{ daily: "Theo ngày", weekly: "Theo tuần" }}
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
                      onClick={() => onSelectList(l.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left outline-none"
                    >
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-foreground">{l.title}</p>
                        {l.isShared && (
                          <Share2
                            className="size-3 shrink-0 text-success"
                            aria-label="Đang chia sẻ"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {l.periodType === "weekly" ? "Tuần" : "Ngày"} · {formatDateVN(l.targetDate)}
                      </p>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Sửa danh sách ${l.title}`}
                        title="Sửa danh sách"
                        onClick={() => onEditList(l)}
                        className="text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Xóa danh sách ${l.title}`}
                        title="Xóa danh sách"
                        onClick={() => onDeleteList(l)}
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
  );
}
