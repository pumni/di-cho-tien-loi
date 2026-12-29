"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface NotificationItem {
  id: string;
  type: "expiring_soon" | "expired" | "system";
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export function NotificationBell({ compact = false }: { compact?: boolean }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.data ?? []);
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(id: string) {
    const res = await fetch(`/api/notifications/${id}/read`, { method: "PATCH" });
    if (res.ok) {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    }
  }

  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) load();
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size={compact ? "icon" : "sm"}
            className={
              compact
                ? "relative border-border-subtle bg-card hover:bg-surface-sunken"
                : "w-full justify-between relative"
            }
            aria-label={
              unreadCount > 0
                ? `Thông báo hạn dùng (${unreadCount} chưa đọc)`
                : "Thông báo hạn dùng"
            }
          >
            <span className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-foreground" />
              {!compact && <span>Thông báo</span>}
            </span>
            {unreadCount > 0 && (
              <span
                className={
                  compact
                    ? "absolute -top-1 -right-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-warm px-1 text-[10px] font-bold leading-none text-warm-foreground shadow-soft tabular-nums"
                    : "inline-flex items-center rounded-full bg-warm-subtle px-1.5 py-0.5 text-[11px] font-semibold leading-none text-warm tabular-nums"
                }
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Button>
        }
      />
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>Thông báo hạn sử dụng</DialogTitle>
            {unreadCount > 0 && (
              <Badge variant="warm" className="tabular-nums">
                {unreadCount} mới
              </Badge>
            )}
          </div>
          <DialogDescription>
            Cảnh báo tự động cho thực phẩm sắp hết hạn trong vòng 3 ngày hoặc đã quá hạn.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <EmptyState
            compact
            icon={BellOff}
            title="Chưa có thông báo nào"
            description="Tủ lạnh của bạn đang ở trạng thái tốt, chưa có món nào sắp hết hạn."
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {items.map((n) => (
              <li
                key={n.id}
                className={`py-3 flex items-start justify-between gap-3 transition-opacity ${
                  n.isRead ? "opacity-60" : ""
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-foreground">{n.title}</p>
                    <Badge
                      variant={
                        n.type === "expired"
                          ? "danger"
                          : n.type === "expiring_soon"
                            ? "warning"
                            : "default"
                      }
                    >
                      {n.type === "expired"
                        ? "Quá hạn"
                        : n.type === "expiring_soon"
                          ? "≤ 3 ngày"
                          : "Hệ thống"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {n.message}
                  </p>
                </div>
                {!n.isRead && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Đánh dấu đã đọc"
                    title="Đánh dấu đã đọc"
                    onClick={() => markRead(n.id)}
                    className="shrink-0 text-primary hover:bg-secondary"
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
