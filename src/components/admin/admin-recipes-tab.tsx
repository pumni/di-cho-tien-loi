"use client";

import { CheckCircle2, ChefHat, Clock, Eye, Search, ShieldCheck, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn, formatQuantity } from "@/lib/utils";
import type { AdminRecipe } from "./types";

export function AdminRecipesTab({
  recipes,
  statusFilter,
  setStatusFilter,
  onReload,
}: {
  recipes: AdminRecipe[];
  statusFilter: "all" | "pending" | "approved";
  setStatusFilter: (v: "all" | "pending" | "approved") => void;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [reviewRecipe, setReviewRecipe] = useState<AdminRecipe | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminRecipe | null>(null);

  const pendingCount = useMemo(() => recipes.filter((r) => !r.isApproved).length, [recipes]);

  const visibleRecipes = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return [...recipes]
      .filter((r) => {
        if (statusFilter === "pending" && r.isApproved) return false;
        if (statusFilter === "approved" && !r.isApproved) return false;
        if (!kw) return true;
        return (
          r.title.toLowerCase().includes(kw) ||
          r.description.toLowerCase().includes(kw) ||
          (r.creatorName ?? "").toLowerCase().includes(kw) ||
          (r.ingredients ?? []).some((i) => i.displayName.toLowerCase().includes(kw))
        );
      })
      .sort((a, b) => {
        if (a.isApproved !== b.isApproved) return a.isApproved ? 1 : -1;
        return a.title.localeCompare(b.title, "vi");
      });
  }, [recipes, search, statusFilter]);

  async function toggleRecipeApproval(recipe: AdminRecipe) {
    const res = await fetch(`/api/recipes/${recipe.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isApproved: !recipe.isApproved }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(
        !recipe.isApproved
          ? `Đã duyệt công thức "${recipe.title}".`
          : `Đã gỡ duyệt công thức "${recipe.title}".`
      );
      if (reviewRecipe?.id === recipe.id) {
        setReviewRecipe({ ...reviewRecipe, isApproved: !recipe.isApproved });
      }
      await onReload();
    } else {
      toast.error(json?.error?.message ?? "Không thể cập nhật trạng thái công thức.");
    }
  }

  async function confirmDeleteRecipe() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/recipes/${deleteTarget.id}`, { method: "DELETE" });
    if (res.ok) {
      if (reviewRecipe?.id === deleteTarget.id) setReviewRecipe(null);
      setDeleteTarget(null);
      toast.success("Đã xóa công thức.");
      await onReload();
    } else {
      setDeleteTarget(null);
      toast.error("Không thể xóa công thức.");
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Kiểm duyệt công thức nấu ăn ({recipes.length})</CardTitle>
          <CardDescription>
            Các công thức chờ duyệt luôn được xếp lên đầu. Bấm vào từng món để đọc đầy đủ nguyên
            liệu, nhãn dị ứng và cách làm trước khi duyệt.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                aria-label="Tìm công thức cần duyệt"
                placeholder="Tìm theo tên món, người tạo hoặc nguyên liệu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "all", label: `Tất cả (${recipes.length})` },
                  { key: "pending", label: `Chờ duyệt (${pendingCount})` },
                  {
                    key: "approved",
                    label: `Đã duyệt (${recipes.length - pendingCount})`,
                  },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  className={cn(
                    "cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors",
                    statusFilter === chip.key
                      ? chip.key === "pending"
                        ? "border-warning/35 bg-warning-subtle text-warning"
                        : "border-primary/25 bg-secondary text-secondary-foreground"
                      : "border-transparent bg-transparent text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {visibleRecipes.length === 0 ? (
            <EmptyState
              compact
              icon={ShieldCheck}
              title={
                statusFilter === "pending"
                  ? "Không còn công thức chờ duyệt"
                  : "Không tìm thấy công thức phù hợp"
              }
              description={
                statusFilter === "pending"
                  ? "Tất cả công thức đã được kiểm duyệt đầy đủ."
                  : "Thử xóa từ khóa hoặc đổi bộ lọc trạng thái."
              }
            />
          ) : (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle">
              {visibleRecipes.map((r) => (
                <li
                  key={r.id}
                  className={cn(
                    "flex flex-col gap-2 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
                    r.isApproved
                      ? "bg-card hover:bg-surface-sunken/35"
                      : "bg-warning-subtle/35 hover:bg-warning-subtle/55"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setReviewRecipe(r)}
                    className="group flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left outline-none"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        r.isApproved ? "bg-success/60" : "bg-warning"
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary group-hover:underline">
                          {r.title}
                        </p>
                        <Badge variant={r.isApproved ? "success" : "warning"}>
                          {r.isApproved ? "Đã duyệt" : "Chờ duyệt"}
                        </Badge>
                        {r.isSystem ? (
                          <Badge variant="muted">Hệ thống</Badge>
                        ) : r.creatorName ? (
                          <Badge variant="default">Đóng góp: {r.creatorName}</Badge>
                        ) : null}
                        {(r.allergenTags?.length ?? 0) > 0 && (
                          <Badge variant="danger" className="text-[10px]">
                            {r.allergenTags?.length} dị ứng
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {r.description} · {r.prepMinutes} phút · {r.servings} khẩu phần ·{" "}
                        {r.ingredients?.length ?? 0} nguyên liệu
                      </p>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5 pl-4 sm:pl-0">
                    <Button
                      size="sm"
                      variant={r.isApproved ? "outline" : "default"}
                      onClick={() => (r.isApproved ? toggleRecipeApproval(r) : setReviewRecipe(r))}
                    >
                      {r.isApproved ? (
                        <>
                          <CheckCircle2 className="size-4" />
                          Gỡ duyệt
                        </>
                      ) : (
                        <>
                          <Eye className="size-4" />
                          Xem &amp; duyệt
                        </>
                      )}
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Sửa chi tiết ${r.title}`}
                      title="Xem chi tiết công thức"
                      onClick={() => setReviewRecipe(r)}
                    >
                      <ChefHat className="size-4 text-muted-foreground" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Xóa công thức ${r.title}`}
                      onClick={() => setDeleteTarget(r)}
                      className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Sheet open={reviewRecipe !== null} onOpenChange={(open) => !open && setReviewRecipe(null)}>
        <SheetContent side="right" className="max-w-lg">
          {reviewRecipe && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <Badge variant={reviewRecipe.isApproved ? "success" : "warning"}>
                    {reviewRecipe.isApproved ? "Đã duyệt" : "Chờ duyệt"}
                  </Badge>
                  {reviewRecipe.isSystem ? (
                    <Badge variant="muted">Hệ thống</Badge>
                  ) : reviewRecipe.creatorName ? (
                    <Badge variant="default">Đóng góp: {reviewRecipe.creatorName}</Badge>
                  ) : (
                    <Badge variant="default">Người dùng đóng góp</Badge>
                  )}
                </div>
                <SheetTitle className="text-xl">{reviewRecipe.title}</SheetTitle>
                <SheetDescription>{reviewRecipe.description}</SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/50 p-3 text-center text-xs tabular-nums">
                  <div>
                    <p className="text-muted-foreground">Thời gian</p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-foreground">
                      <Clock className="size-3.5" />
                      {reviewRecipe.prepMinutes}p
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Khẩu phần</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {reviewRecipe.servings} người
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Lượt nấu</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {reviewRecipe.cookCount}
                    </p>
                  </div>
                </div>

                {(reviewRecipe.creatorEmail || reviewRecipe.createdAt) && (
                  <p className="text-xs text-muted-foreground">
                    {reviewRecipe.creatorEmail ? `Email gửi: ${reviewRecipe.creatorEmail}` : ""}
                    {reviewRecipe.creatorEmail && reviewRecipe.createdAt ? " · " : ""}
                    {reviewRecipe.createdAt
                      ? `Ngày tạo: ${new Date(reviewRecipe.createdAt).toLocaleDateString("vi-VN")}`
                      : ""}
                  </p>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    Nhãn dị ứng &amp; Ẩm thực
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(reviewRecipe.cuisineTags ?? []).map((tag) => (
                      <Badge key={`c-${tag}`} variant="default">
                        {tag}
                      </Badge>
                    ))}
                    {(reviewRecipe.allergenTags?.length ?? 0) > 0 ? (
                      reviewRecipe.allergenTags?.map((tag) => (
                        <Badge key={`a-${tag}`} variant="danger">
                          Dị ứng: {tag}
                        </Badge>
                      ))
                    ) : (
                      <Badge variant="muted">Không ghi nhận dị ứng</Badge>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    Nguyên liệu ({reviewRecipe.ingredients?.length ?? 0})
                  </h4>
                  {(reviewRecipe.ingredients?.length ?? 0) === 0 ? (
                    <p className="text-xs text-muted-foreground">Chưa có danh sách nguyên liệu.</p>
                  ) : (
                    <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-sunken/40">
                      {reviewRecipe.ingredients?.map((i) => (
                        <li
                          key={`${i.displayName}-${i.unitLabel}-${i.quantity}`}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                        >
                          <span className="font-medium text-foreground">{i.displayName}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatQuantity(i.quantity)} {i.unitLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    Hướng dẫn chế biến
                  </h4>
                  <div className="rounded-xl border border-border-subtle bg-card p-4 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                    {reviewRecipe.instructions}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  <Button
                    className="flex-1"
                    variant={reviewRecipe.isApproved ? "outline" : "default"}
                    onClick={() => toggleRecipeApproval(reviewRecipe)}
                  >
                    <CheckCircle2 className="size-4" />
                    {reviewRecipe.isApproved ? "Gỡ duyệt công thức" : "Duyệt công thức"}
                  </Button>
                  <Button
                    variant="outline"
                    className="border-destructive/25 text-destructive hover:bg-destructive-subtle"
                    onClick={() => setDeleteTarget(reviewRecipe)}
                  >
                    <Trash2 className="size-4" />
                    Xóa
                  </Button>
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa công thức nấu ăn?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa công thức &ldquo;{deleteTarget?.title}&rdquo;?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteRecipe}>Xóa công thức</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
