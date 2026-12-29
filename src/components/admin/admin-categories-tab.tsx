"use client";

import { FolderOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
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
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { AdminCategory } from "./types";

export function AdminCategoriesTab({
  categories,
  loading,
  onReload,
}: {
  categories: AdminCategory[];
  loading: boolean;
  onReload: () => Promise<void>;
}) {
  const [catName, setCatName] = useState("");
  const [catTip, setCatTip] = useState("");
  const [catDays, setCatDays] = useState("7");
  const [creating, setCreating] = useState(false);

  const [editCat, setEditCat] = useState<AdminCategory | null>(null);
  const [editName, setEditName] = useState("");
  const [editTip, setEditTip] = useState("");
  const [editDays, setEditDays] = useState("7");
  const [saving, setSaving] = useState(false);
  const [deleteCat, setDeleteCat] = useState<AdminCategory | null>(null);

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName,
          storageTip: catTip,
          defaultShelfLifeDays: Number(catDays),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setCatName("");
        setCatTip("");
        setCatDays("7");
        toast.success("Đã thêm danh mục mới.");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm danh mục.");
      }
    } finally {
      setCreating(false);
    }
  }

  function openEditCategory(cat: AdminCategory) {
    setEditCat(cat);
    setEditName(cat.name);
    setEditTip(cat.storageTip);
    setEditDays(String(cat.defaultShelfLifeDays));
  }

  async function saveEditCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!editCat) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/categories/${editCat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          storageTip: editTip,
          defaultShelfLifeDays: Number(editDays),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setEditCat(null);
        toast.success("Đã cập nhật danh mục.");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật danh mục.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteCategory() {
    if (!deleteCat) return;
    const res = await fetch(`/api/admin/categories/${deleteCat.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      setDeleteCat(null);
      toast.success("Đã xóa danh mục.");
      await onReload();
    } else {
      setDeleteCat(null);
      toast.error(json?.error?.message ?? "Không thể xóa danh mục.");
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Quản lý danh mục thực phẩm chuẩn</CardTitle>
          <CardDescription>
            Cấu hình mẹo bảo quản và số ngày hạn dùng gợi ý cho từng nhóm hàng.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={createCategory}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
          >
            <Input
              className="sm:col-span-3"
              aria-label="Tên danh mục mới"
              placeholder="Tên danh mục..."
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
            <Input
              className="sm:col-span-5"
              aria-label="Gợi ý bảo quản tối ưu"
              placeholder="Gợi ý bảo quản tối ưu..."
              required
              value={catTip}
              onChange={(e) => setCatTip(e.target.value)}
            />
            <Input
              className="sm:col-span-2"
              aria-label="Hạn dùng mặc định (ngày)"
              type="number"
              min={1}
              max={365}
              required
              value={catDays}
              onChange={(e) => setCatDays(e.target.value)}
              title="Hạn dùng mặc định (ngày)"
            />
            <Button type="submit" className="sm:col-span-2" disabled={creating}>
              <Plus className="size-4" />
              Thêm
            </Button>
          </form>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : categories.length === 0 ? (
            <EmptyState
              compact
              icon={FolderOpen}
              title="Chưa có danh mục nào"
              description="Thêm danh mục đầu tiên để phân loại thực phẩm."
            />
          ) : (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle">
              {categories.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-2 bg-card px-4 py-3 transition-colors hover:bg-surface-sunken/35 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{c.name}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{c.storageTip}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant="muted" className="tabular-nums">
                      Mặc định {c.defaultShelfLifeDays} ngày
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Sửa danh mục ${c.name}`}
                      onClick={() => openEditCategory(c)}
                    >
                      <Pencil className="size-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Xóa danh mục ${c.name}`}
                      onClick={() => setDeleteCat(c)}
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

      <Dialog open={editCat !== null} onOpenChange={(open) => !open && setEditCat(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa danh mục thực phẩm</DialogTitle>
            <DialogDescription>
              Cập nhật tên, mẹo bảo quản và số ngày hạn dùng mặc định.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditCategory} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-cat-name">Tên danh mục</Label>
                <Input
                  id="edit-cat-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-cat-tip">Gợi ý bảo quản tối ưu</Label>
                <Textarea
                  id="edit-cat-tip"
                  value={editTip}
                  onChange={(e) => setEditTip(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-cat-days">Hạn dùng mặc định (ngày)</Label>
                <Input
                  id="edit-cat-days"
                  type="number"
                  min={1}
                  max={365}
                  value={editDays}
                  onChange={(e) => setEditDays(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditCat(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteCat !== null} onOpenChange={(open) => !open && setDeleteCat(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa danh mục thực phẩm?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa danh mục &ldquo;{deleteCat?.name}&rdquo;? Thao tác có thể bị từ
              chối nếu đang có thực phẩm sử dụng danh mục này.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteCategory}>Xóa danh mục</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
