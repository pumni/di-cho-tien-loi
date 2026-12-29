"use client";

import {
  Check,
  CheckCircle2,
  Circle,
  MoreHorizontal,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatQuantity } from "@/lib/utils";
import type { FamilyMember, ShoppingItem } from "./types";

interface ShoppingItemRowProps {
  item: ShoppingItem;
  members: FamilyMember[];
  onTogglePurchased: (item: ShoppingItem) => void;
  onAssign: (itemId: string, assignedTo: string | null) => void;
  onEdit: (item: ShoppingItem) => void;
  onDelete: (item: ShoppingItem) => void;
}

function getShortMemberName(fullName: string) {
  // Strip role suffix like "(Chủ hộ)" if present in seed data so pills stay clean
  return fullName.replace(/\s*\([^)]*\)\s*$/, "").trim() || fullName;
}

export function ShoppingItemRow({
  item,
  members,
  onTogglePurchased,
  onAssign,
  onEdit,
  onDelete,
}: ShoppingItemRowProps) {
  const locked = item.movedToFridge;
  const assigneeLabel = item.assignedToName ? getShortMemberName(item.assignedToName) : null;

  return (
    <li
      className={cn(
        "group flex items-center gap-2 px-3 py-2.5 transition-colors sm:gap-3 sm:px-4",
        item.isPurchased ? "bg-surface-sunken/40" : "hover:bg-surface-sunken/30"
      )}
    >
      <button
        type="button"
        disabled={locked}
        onClick={() => onTogglePurchased(item)}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/35 sm:gap-3",
          locked ? "cursor-default" : "cursor-pointer"
        )}
        aria-label={
          locked
            ? `${item.itemName} đã chuyển vào tủ lạnh`
            : item.isPurchased
              ? `Bỏ đánh dấu đã mua ${item.itemName}`
              : `Đánh dấu đã mua ${item.itemName}`
        }
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95">
          {item.isPurchased ? (
            <CheckCircle2 className={cn("size-5", locked ? "text-success/70" : "text-success")} />
          ) : (
            <Circle className="size-5 text-muted-foreground/65 transition-colors group-hover:text-primary" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate text-sm font-medium",
              item.isPurchased ? "text-muted-foreground line-through" : "text-foreground"
            )}
          >
            {item.itemName}
          </p>
          <p className="truncate text-xs text-muted-foreground tabular-nums">
            <span>
              {formatQuantity(item.quantity)} {item.unitLabel}
            </span>
            {item.note ? <span className="font-normal"> · {item.note}</span> : null}
          </p>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        {locked ? (
          <Badge variant="success" className="px-2 py-0.5 text-[11px]">
            Đã vào tủ
          </Badge>
        ) : members.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label={
                    assigneeLabel
                      ? `Người mua: ${assigneeLabel}. Bấm để đổi`
                      : `Phân công người mua cho ${item.itemName}`
                  }
                  className={cn(
                    "inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                    assigneeLabel
                      ? "bg-secondary/80 text-secondary-foreground hover:bg-secondary"
                      : "text-muted-foreground/80 hover:bg-surface-sunken hover:text-foreground"
                  )}
                />
              }
            >
              {assigneeLabel ? (
                <>
                  <Avatar
                    name={assigneeLabel}
                    size="sm"
                    className="size-5 border-0 bg-primary/15 text-[10px] text-primary"
                  />
                  <span className="hidden max-w-28 truncate sm:inline">{assigneeLabel}</span>
                </>
              ) : (
                <>
                  <UserPlus className="size-3.5" />
                  <span className="hidden text-[11px] sm:inline">Giao</span>
                </>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Phân công đi mua</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => onAssign(item.id, null)}>
                  <span className="flex-1">Chưa giao</span>
                  {!item.assignedTo && <Check className="text-primary" />}
                </DropdownMenuItem>
                {members.map((m) => (
                  <DropdownMenuItem key={m.userId} onClick={() => onAssign(item.id, m.userId)}>
                    <Avatar
                      name={getShortMemberName(m.fullName)}
                      size="sm"
                      className="size-5 text-[9px]"
                    />
                    <span className="flex-1 truncate">{m.fullName}</span>
                    {item.assignedTo === m.userId && <Check className="text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Tùy chọn cho ${item.itemName}`}
                className="text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
              />
            }
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!locked && (
              <DropdownMenuItem onClick={() => onEdit(item)}>
                <Pencil />
                <span>Chỉnh sửa mặt hàng</span>
              </DropdownMenuItem>
            )}
            {!locked && <DropdownMenuSeparator />}
            <DropdownMenuItem variant="destructive" onClick={() => onDelete(item)}>
              <Trash2 />
              <span>Xóa mặt hàng</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
