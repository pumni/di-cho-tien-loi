"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface TargetListOption {
  id: string;
  title: string;
  periodType: string;
}

export const NEW_LIST_VALUE = "__new__";

export function useShoppingListOptions(open: boolean) {
  const [lists, setLists] = useState<TargetListOption[]>([]);
  const [targetListId, setTargetListId] = useState<string>(NEW_LIST_VALUE);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/shopping-lists")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !Array.isArray(json?.data)) return;
        const opts: TargetListOption[] = json.data;
        setLists(opts);
        // Default to the newest weekly list if one exists, otherwise create new
        const preferred = opts.find((l) => l.periodType === "weekly") ?? opts[0];
        setTargetListId((prev) => {
          if (prev !== NEW_LIST_VALUE && opts.some((o) => o.id === prev)) return prev;
          return preferred?.id ?? NEW_LIST_VALUE;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  return { lists, targetListId, setTargetListId };
}

export function TargetListPicker({
  id = "target-shopping-list",
  lists,
  value,
  onChange,
}: {
  id?: string;
  lists: TargetListOption[];
  value: string;
  onChange: (val: string) => void;
}) {
  const items = [
    { value: NEW_LIST_VALUE, label: "+ Tạo danh sách mua sắm mới" },
    ...lists.map((l) => ({
      value: l.id,
      label: `${l.title} (${l.periodType === "weekly" ? "Tuần" : "Ngày"})`,
    })),
  ];

  return (
    <div className="space-y-1.5 border-t border-border-subtle pt-3">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        Đưa nguyên liệu thiếu vào danh sách
      </Label>
      <Select
        value={value}
        items={items}
        onValueChange={(val) => {
          if (val) onChange(val);
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value !== NEW_LIST_VALUE && (
        <p className="text-[11px] text-muted-foreground">
          Nếu món đã có trong danh sách (chưa mua) và cùng nhóm đơn vị, hệ thống tự động cộng gộp số
          lượng.
        </p>
      )}
    </div>
  );
}
