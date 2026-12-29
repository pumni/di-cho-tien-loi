"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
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
            variant={compact ? "ghost" : "outline"}
            size={compact ? "icon" : "sm"}
            className={compact ? "relative" : "w-full justify-between relative"}
            aria-label="Thông báo hạn dùng"
          >
            <span className="flex items-center gap-2">
              <Bell className="h-4 w-4" />
              {!compact && <span>Thông báo</span>}
            </span>
            {unreadCount > 0 && (
              <Badge
                variant="warning"
                className={
                  compact
                    ? "absolute -top-1 -right-1 h-4 min-w-4 px-1 text-xs leading-none justify-center tabular-nums"
                    : "px-1.5 py-0 text-xs leading-none tabular-nums"
                }
              >
                {unreadCount}
              </Badge>
            )}
          </Button>
        }
      />
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Thông báo hạn sử dụng</DialogTitle>
          <DialogDescription>
            Cảnh báo tự động cho thực phẩm sắp hết hạn trong vòng 3 ngày hoặc đã quá hạn.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            Không có thông báo nào. Tủ lạnh của bạn đang ở trạng thái tốt!
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((n) => (
              <li
                key={n.id}
                className={`py-3 flex items-start justify-between gap-3 ${
                  n.isRead ? "opacity-60" : ""
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{n.title}</p>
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
                  <p className="text-xs text-muted-foreground">{n.message}</p>
                </div>
                {!n.isRead && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Đánh dấu đã đọc"
                    onClick={() => markRead(n.id)}
                  >
                    <Check className="h-4 w-4 text-primary" />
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
