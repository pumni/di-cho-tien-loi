"use client";

import { CheckCircle2, Circle, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatQuantity } from "@/lib/utils";
import type { FamilyMember, ShoppingItem } from "./types";

interface ShoppingItemRowProps {
  item: ShoppingItem;
  members: FamilyMember[];
  onTogglePurchased: (item: ShoppingItem) => void;
  onAssign: (itemId: string, assignedTo: string | null) => void;
  onEdit: (item: ShoppingItem) => void;
  onDelete: (item: ShoppingItem) => void;
}

export function ShoppingItemRow({
  item,
  members,
  onTogglePurchased,
  onAssign,
  onEdit,
  onDelete,
}: ShoppingItemRowProps) {
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 transition-colors sm:flex-nowrap ${
        item.isPurchased ? "bg-surface-sunken/45" : "hover:bg-surface-sunken/30"
      }`}
    >
      <button
        type="button"
        onClick={() => onTogglePurchased(item)}
        className="flex min-w-[160px] flex-1 cursor-pointer items-center gap-3 text-left outline-none"
        aria-label={
          item.isPurchased
            ? `Bỏ đánh dấu đã mua ${item.itemName}`
            : `Đánh dấu đã mua ${item.itemName}`
        }
      >
        {item.isPurchased ? (
          <CheckCircle2 className="size-5 shrink-0 text-success" />
        ) : (
          <Circle className="size-5 shrink-0 text-muted-foreground/70" />
        )}
        <div className="min-w-0">
          <p
            className={`truncate text-sm font-medium ${
              item.isPurchased ? "text-muted-foreground line-through" : "text-foreground"
            }`}
          >
            {item.itemName}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatQuantity(item.quantity)} {item.unitLabel}
            {item.note ? ` · ${item.note}` : ""}
          </p>
        </div>
      </button>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {members.length > 0 && !item.movedToFridge && (
          <Select
            value={item.assignedTo ?? "__none__"}
            items={[
              { value: "__none__", label: "Chưa giao" },
              ...members.map((m) => ({ value: m.userId, label: m.fullName })),
            ]}
            onValueChange={(val) => onAssign(item.id, !val || val === "__none__" ? null : val)}
          >
            <SelectTrigger
              uiSize="sm"
              className="w-32"
              aria-label={`Phân công người mua cho ${item.itemName}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Chưa giao</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.userId} value={m.userId}>
                  {m.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {item.movedToFridge && <Badge variant="success">Đã vào tủ</Badge>}
        {!item.movedToFridge && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Sửa ${item.itemName}`}
            title="Chỉnh sửa mặt hàng"
            onClick={() => onEdit(item)}
            className="text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <Pencil className="size-3.5" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Xóa ${item.itemName}`}
          title="Xóa mặt hàng"
          onClick={() => onDelete(item)}
          className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </li>
  );
}
