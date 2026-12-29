"use client";

import {
  CheckCircle2,
  Circle,
  Clock,
  Refrigerator,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

type PreviewTab = "fridge" | "shopping" | "ai";

const DEMO_SHOPPING = [
  { id: "s1", name: "Cà chua bi hữu cơ", qty: "500 g", done: true },
  { id: "s2", name: "Thịt ba rọi heo", qty: "400 g", done: true },
  { id: "s3", name: "Hành lá & ngò rí", qty: "1 bó", done: false },
  { id: "s4", name: "Đậu hũ non", qty: "2 bìa", done: false },
];

export function InteractivePreview() {
  const [tab, setTab] = useState<PreviewTab>("fridge");
  const [checked, setChecked] = useState<Record<string, boolean>>({
    s1: true,
    s2: true,
    s3: false,
    s4: false,
  });

  const doneCount = DEMO_SHOPPING.filter((item) => checked[item.id]).length;
  const pct = Math.round((doneCount / DEMO_SHOPPING.length) * 100);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
      {/* Window chrome */}
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-sidebar px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
        </div>
        <div
          role="tablist"
          aria-label="Xem thử tính năng chính"
          className="inline-flex items-center gap-0.5 rounded-lg border border-border-subtle bg-surface-sunken p-0.5"
        >
          {(
            [
              { id: "fridge", label: "Tủ lạnh", icon: Refrigerator },
              { id: "shopping", label: "Mua sắm", icon: ShoppingCart },
              { id: "ai", label: "Gợi ý AI", icon: Sparkles },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-card text-foreground shadow-soft"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className={cn("size-3.5", active && "text-primary")} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Preview canvas */}
      <div className="min-h-[268px] p-5">
        {tab === "fridge" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-heading text-sm font-semibold text-foreground">
                  Cảnh báo hạn dùng hôm nay
                </p>
                <p className="text-xs text-muted-foreground">
                  Tự động ưu tiên món sắp hết hạn ≤ 3 ngày
                </p>
              </div>
              <Badge variant="warning" className="tabular-nums">
                2 cần dùng sớm
              </Badge>
            </div>

            <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-background/60">
              <li className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-warning" />
                  <div>
                    <p className="text-sm font-medium text-foreground">Cải bó xôi hữu cơ</p>
                    <p className="text-xs text-muted-foreground tabular-nums">300 g · Ngăn mát</p>
                  </div>
                </div>
                <Badge variant="warning" className="tabular-nums">
                  Còn 1 ngày
                </Badge>
              </li>
              <li className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-warning" />
                  <div>
                    <p className="text-sm font-medium text-foreground">Ức gà phi lê</p>
                    <p className="text-xs text-muted-foreground tabular-nums">500 g · Ngăn mát</p>
                  </div>
                </div>
                <Badge variant="cooler" className="tabular-nums">
                  Còn 2 ngày
                </Badge>
              </li>
              <li className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-success" />
                  <div>
                    <p className="text-sm font-medium text-foreground">Trứng gà ta</p>
                    <p className="text-xs text-muted-foreground tabular-nums">8 quả · Ngăn mát</p>
                  </div>
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">Còn 11 ngày</span>
              </li>
            </ul>
          </div>
        )}

        {tab === "shopping" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-heading text-sm font-semibold text-foreground">
                  Đi chợ cuối tuần
                </p>
                <p className="text-xs text-muted-foreground">
                  Thử bấm vào từng món để xem tiến độ đồng bộ
                </p>
              </div>
              <Badge variant={pct === 100 ? "success" : "default"} className="tabular-nums">
                {doneCount}/{DEMO_SHOPPING.length} đã mua
              </Badge>
            </div>

            <Progress
              value={pct}
              size="sm"
              variant={pct === 100 ? "success" : "default"}
              aria-label="Tiến độ mua sắm thử nghiệm"
            />

            <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-background/60">
              {DEMO_SHOPPING.map((item) => {
                const isDone = checked[item.id];
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-sunken/50"
                    >
                      <span className="flex items-center gap-2.5">
                        {isDone ? (
                          <CheckCircle2 className="size-4.5 text-success" />
                        ) : (
                          <Circle className="size-4.5 text-muted-foreground/70" />
                        )}
                        <span
                          className={cn(
                            "text-sm font-medium",
                            isDone ? "text-muted-foreground line-through" : "text-foreground"
                          )}
                        >
                          {item.name}
                        </span>
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">{item.qty}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {tab === "ai" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Sparkles className="size-3.5" />
                Đối chiếu kho thực tế & lọc dị ứng
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                <Clock className="size-3.5" /> 25 phút · <Users className="size-3.5" /> 3
              </span>
            </div>

            <div className="space-y-3 rounded-xl border border-border-subtle bg-background/60 p-4">
              <div>
                <p className="font-heading text-base font-bold text-foreground">
                  Canh cải bó xôi thịt gà băm
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Món canh thanh mát tận dụng trọn vẹn 2 nguyên liệu sắp hết hạn trong ngăn mát mà
                  không cần đi mua thêm.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="warning">Ưu tiên: Cải bó xôi</Badge>
                <Badge variant="warning">Ưu tiên: Ức gà</Badge>
                <Badge variant="success">Đủ nguyên liệu</Badge>
              </div>
              <div className="border-t border-border-subtle pt-2.5 text-[11px] text-muted-foreground">
                Không gửi thông tin cá nhân lên AI · Tự động fallback rule-based khi mất kết nối.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
