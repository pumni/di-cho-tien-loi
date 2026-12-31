"use client";

import { ArrowRight, Bell, BellOff, Check, CheckCheck, Sparkles } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  type NotificationItem,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from "@/hooks/queries/use-shared";

const EMPTY_NOTIFICATIONS: NotificationItem[] = [];

export function NotificationBell({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { data, refetch } = useNotificationsQuery();
  const items = data ?? EMPTY_NOTIFICATIONS;
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllReadMutation = useMarkAllNotificationsReadMutation();
  const markingAll = markAllReadMutation.isPending;

  async function markRead(id: string) {
    try {
      await markReadMutation.mutateAsync(id);
    } catch {
      // Bỏ qua lỗi mạng tạm thời — cache sẽ được đồng bộ lại khi mở popover
    }
  }

  async function markAllRead() {
    const unreadIds = items.filter((i) => !i.isRead).map((i) => i.id);
    if (unreadIds.length === 0) return;
    try {
      await markAllReadMutation.mutateAsync(unreadIds);
    } catch {
      // Mutation hook đã rollback về trạng thái trước đó
    }
  }

  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) void refetch();
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size={compact ? "icon-sm" : "sm"}
            className={
              compact
                ? "relative text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                : "relative w-full justify-between"
            }
            aria-label={
              unreadCount > 0
                ? `Thông báo hạn dùng (${unreadCount} chưa đọc)`
                : "Thông báo hạn dùng"
            }
          >
            <span className="flex items-center gap-2">
              <Bell className="size-4.5" />
              {!compact && <span>Thông báo</span>}
            </span>
            {unreadCount > 0 && (
              <span
                className={
                  compact
                    ? "absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-warm px-1 text-[10px] leading-none font-bold text-warm-foreground tabular-nums ring-2 ring-card"
                    : "inline-flex items-center rounded-full bg-warm-subtle px-1.5 py-0.5 text-[11px] leading-none font-semibold text-warm tabular-nums"
                }
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Button>
        }
      />

      <PopoverContent
        align="end"
        side="bottom"
        sideOffset={8}
        className="flex w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <PopoverTitle>Thông báo hạn dùng</PopoverTitle>
              {unreadCount > 0 && (
                <Badge variant="warm" className="px-1.5 py-0 text-[10px] tabular-nums">
                  {unreadCount} mới
                </Badge>
              )}
            </div>
            <PopoverDescription className="mt-0.5">
              Thực phẩm sắp hết hạn ≤ 3 ngày hoặc đã quá hạn.
            </PopoverDescription>
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="xs"
              disabled={markingAll}
              onClick={markAllRead}
              className="shrink-0 text-primary hover:bg-secondary"
            >
              <CheckCheck className="size-3.5" />
              Đọc hết
            </Button>
          )}
        </div>

        <ScrollArea className="max-h-[min(22rem,60dvh)]">
          <div className="px-3 py-1">
            {items.length === 0 ? (
              <div className="py-2">
                <EmptyState
                  compact
                  icon={BellOff}
                  title="Chưa có thông báo nào"
                  description="Tủ lạnh đang ở trạng thái tốt."
                />
              </div>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {items.map((n) => (
                  <li
                    key={n.id}
                    className={`flex items-start justify-between gap-2.5 px-1 py-3 transition-opacity ${
                      n.isRead ? "opacity-60" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.isRead) void markRead(n.id);
                          setOpen(false);
                          const target = n.refItemName
                            ? `/fridge?q=${encodeURIComponent(n.refItemName)}`
                            : "/fridge?expiryState=expiring";
                          router.push(target as Route);
                        }}
                        className="w-full cursor-pointer text-left outline-none hover:opacity-80"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`size-1.5 shrink-0 rounded-full ${
                              n.type === "expired"
                                ? "bg-destructive"
                                : n.type === "expiring_soon"
                                  ? "bg-warning"
                                  : "bg-primary"
                            }`}
                          />
                          <p className="text-xs leading-snug font-semibold text-foreground">
                            {n.title}
                          </p>
                        </div>
                        <p className="mt-1 pl-3 text-xs leading-relaxed text-muted-foreground">
                          {n.message}
                        </p>
                      </button>
                      {n.type === "expiring_soon" && (
                        <div className="pt-0.5 pl-3">
                          <Link
                            href="/ai-suggest"
                            prefetch={true}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                          >
                            <Sparkles className="size-3" />
                            Gợi ý món từ đồ sắp hết hạn
                          </Link>
                        </div>
                      )}
                    </div>
                    {!n.isRead && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Đánh dấu đã đọc"
                        title="Đánh dấu đã đọc"
                        onClick={() => markRead(n.id)}
                        className="size-7 shrink-0 text-primary hover:bg-secondary"
                      >
                        <Check className="size-3.5" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </ScrollArea>

        <div className="border-t border-border-subtle bg-surface-sunken/40 px-4 py-2.5">
          <Link
            href="/fridge?expiryState=expiring"
            prefetch={true}
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            Xem thực phẩm sắp hết hạn
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
