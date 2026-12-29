"use client";

import { ChefHat, Info, MoreHorizontal, Pencil, Trash2, Utensils, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatDateVN, formatQuantity } from "@/lib/utils";
import { type FridgeDensity, type FridgeItem, fridgeLocationLabel } from "./types";

interface FridgeItemRowProps {
  item: FridgeItem;
  density: FridgeDensity;
  onShowTip: (item: FridgeItem) => void;
  onConsume: (item: FridgeItem) => void;
  onEdit: (item: FridgeItem) => void;
  onWaste: (item: FridgeItem) => void;
  onDelete: (item: FridgeItem) => void;
}

export function FridgeItemRow({
  item,
  density,
  onShowTip,
  onConsume,
  onEdit,
  onWaste,
  onDelete,
}: FridgeItemRowProps) {
  const isExpired = item.expiryState === "expired";
  const isExpiring = item.expiryState === "expiring";
  const compact = density === "compact";

  return (
    <li
      className={cn(
        "flex flex-col gap-2 transition-colors hover:bg-surface-sunken/35 sm:flex-row sm:items-center sm:justify-between",
        compact ? "px-3.5 py-2 sm:px-4" : "gap-3 px-4 py-3.5 sm:px-5"
      )}
    >
      {/* Item info */}
      <div className={cn("min-w-0 flex-1", compact ? "space-y-0.5" : "space-y-1")}>
        <div className="flex flex-wrap items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "size-2 shrink-0 rounded-full",
              isExpired ? "bg-destructive" : isExpiring ? "bg-warning" : "bg-success/60"
            )}
          />
          <p
            className={cn(
              "font-semibold text-foreground",
              compact ? "text-xs sm:text-sm" : "text-sm sm:text-[15px]"
            )}
          >
            {item.itemName}
          </p>
          {(isExpired || isExpiring) && (
            <Badge
              variant={isExpired ? "danger" : "warning"}
              className="px-2 py-0 text-[11px] tabular-nums"
            >
              {item.daysLeft < 0
                ? `Quá hạn ${Math.abs(item.daysLeft)} ngày`
                : item.daysLeft === 0
                  ? "Hết hạn hôm nay"
                  : `Còn ${item.daysLeft} ngày`}
            </Badge>
          )}
          {!isExpired && !isExpiring && (
            <span className="text-xs text-muted-foreground tabular-nums">
              · Còn {item.daysLeft} ngày
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-4 text-xs text-muted-foreground">
          <span>{item.categoryName}</span>
          <span aria-hidden="true">·</span>
          <span>{fridgeLocationLabel[item.storageLocation] ?? item.storageLocation}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">HSD {formatDateVN(item.expiryDate)}</span>
          <button
            type="button"
            onClick={() => onShowTip(item)}
            className="ml-1 inline-flex cursor-pointer items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            title={item.storageTip}
            aria-label={`Xem mẹo bảo quản ${item.itemName}`}
          >
            <Info className="size-3.5" />
            {!compact && (
              <span className="hidden underline decoration-border underline-offset-2 md:inline">
                Bảo quản
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Quantity + actions */}
      <div className="flex shrink-0 items-center justify-between gap-2.5 pl-4 sm:justify-end sm:pl-0">
        <span
          className={cn(
            "font-semibold text-foreground tabular-nums sm:min-w-[84px] sm:text-right",
            compact ? "text-xs sm:text-sm" : "text-sm"
          )}
        >
          {formatQuantity(item.quantity)} {item.unitLabel}
        </span>
        <div className="flex items-center gap-1">
          {(isExpired || isExpiring) && !isExpired && (
            <Link
              href={`/recipes?q=${encodeURIComponent(item.itemName)}` as Route}
              title={`Tìm món dùng ${item.itemName}`}
            >
              <Button size={compact ? "xs" : "sm"} variant="secondary">
                <ChefHat className="size-3.5" />
                <span className="hidden sm:inline">Tìm món</span>
              </Button>
            </Link>
          )}
          <Button size={compact ? "xs" : "sm"} variant="outline" onClick={() => onConsume(item)}>
            <Utensils className="size-3.5" />
            Đã dùng
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Tùy chọn khác cho ${item.itemName}`}
                  className="text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                />
              }
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="bottom">
              <DropdownMenuItem
                render={<Link href={`/recipes?q=${encodeURIComponent(item.itemName)}` as Route} />}
              >
                <ChefHat />
                <span>Tìm món dùng nguyên liệu này</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onEdit(item)}>
                <Pencil />
                <span>Chỉnh sửa lô hàng</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="warning" onClick={() => onWaste(item)}>
                <Trash2 />
                <span>Đánh dấu bỏ đi (lãng phí)</span>
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => onDelete(item)}>
                <X />
                <span>Xóa bản ghi nhập nhầm</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </li>
  );
}
