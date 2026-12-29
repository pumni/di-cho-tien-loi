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
import { useShoppingListsQuery } from "@/hooks/queries/use-shopping";

export interface TargetListOption {
  id: string;
  title: string;
  periodType: string;
}

export const NEW_LIST_VALUE = "__new__";

const EMPTY_TARGET_LIST_OPTIONS: TargetListOption[] = [];

export function useShoppingListOptions(open: boolean) {
  const [targetListId, setTargetListId] = useState<string>(NEW_LIST_VALUE);
  const { data, isSuccess } = useShoppingListsQuery({ enabled: open });
  const lists: TargetListOption[] = data ?? EMPTY_TARGET_LIST_OPTIONS;

  useEffect(() => {
    if (!open || !isSuccess || !data) return;
    // Default to the newest weekly list if one exists, otherwise create new
    const preferred = data.find((list) => list.periodType === "weekly") ?? data[0];
    setTargetListId((prev) => {
      if (prev !== NEW_LIST_VALUE && data.some((option) => option.id === prev)) return prev;
      return preferred?.id ?? NEW_LIST_VALUE;
    });
  }, [open, isSuccess, data]);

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
