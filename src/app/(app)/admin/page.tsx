"use client";

import {
  BookOpen,
  FolderOpen,
  Pencil,
  Plus,
  Refrigerator,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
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
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KpiValue, PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

interface Metrics {
  totalUsers: number;
  totalFridgeItems: number;
  totalRecipes: number;
  aiCalls: { gemini: number; fallback: number; cache: number };
}
interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: "owner" | "member" | "admin";
  isActive: boolean;
}
interface Category {
  id: string;
  name: string;
  storageTip: string;
  defaultShelfLifeDays: number;
}

export default function AdminPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [catName, setCatName] = useState("");
  const [catTip, setCatTip] = useState("");
  const [catDays, setCatDays] = useState("7");
  const [creatingCat, setCreatingCat] = useState(false);

  const [editCat, setEditCat] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");
  const [editTip, setEditTip] = useState("");
  const [editDays, setEditDays] = useState("7");
  const [savingCat, setSavingCat] = useState(false);
  const [deleteCat, setDeleteCat] = useState<Category | null>(null);

  const load = useCallback(async () => {
    try {
      const [mRes, uRes, cRes] = await Promise.all([
        fetch("/api/admin/metrics"),
        fetch("/api/admin/users"),
        fetch("/api/admin/categories"),
      ]);
      if (mRes.status === 403 || uRes.status === 403) {
        setError("Bạn không có quyền truy cập trang quản trị (cần vai trò quản trị viên).");
        return;
      }
      const [mJson, uJson, cJson] = await Promise.all([mRes.json(), uRes.json(), cRes.json()]);
      setMetrics(mJson.data);
      setUsers(uJson.data);
      setCategories(cJson.data ?? []);
    } catch {
      setError("Không thể tải dữ liệu quản trị.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function updateUser(
    id: string,
    payload: { role?: "owner" | "member" | "admin"; isActive?: boolean }
  ) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...payload }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success("Đã cập nhật tài khoản người dùng.");
      await load();
    } else {
      toast.error(json?.error?.message ?? "Không thể cập nhật tài khoản.");
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setCreatingCat(true);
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
        toast.success("Đã thêm danh mục thực phẩm mới.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm danh mục.");
      }
    } finally {
      setCreatingCat(false);
    }
  }

  function openEditCategory(cat: Category) {
    setEditCat(cat);
    setEditName(cat.name);
    setEditTip(cat.storageTip);
    setEditDays(String(cat.defaultShelfLifeDays));
  }

  async function saveEditCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!editCat) return;
    setSavingCat(true);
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
        toast.success("Đã cập nhật danh mục thực phẩm.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật danh mục.");
      }
    } finally {
      setSavingCat(false);
    }
  }

  async function confirmDeleteCategory() {
    if (!deleteCat) return;
    const res = await fetch(`/api/admin/categories/${deleteCat.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      setDeleteCat(null);
      toast.success("Đã xóa danh mục thực phẩm.");
      await load();
    } else {
      setDeleteCat(null);
      toast.error(
        json?.error?.message ?? "Không thể xóa danh mục (có thể đang được thực phẩm tham chiếu)."
      );
    }
  }

  if (error) {
    return <Alert variant="danger">{error}</Alert>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản trị hệ thống"
        description="Quản lý tài khoản, danh mục thực phẩm chuẩn và giám sát thống kê AI (Gemini / Cache / Fallback)."
      />

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Tổng người dùng
            </CardTitle>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-primary">
              <Users className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue>{metrics?.totalUsers ?? 0}</KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Lô thực phẩm
            </CardTitle>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warm-subtle text-warm">
              <Refrigerator className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue>{metrics?.totalFridgeItems ?? 0}</KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Công thức nền
            </CardTitle>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <BookOpen className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue>{metrics?.totalRecipes ?? 0}</KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Lượt gọi AI (G / C / FB)
            </CardTitle>
            <Sparkles className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              <p className="font-heading text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {metrics?.aiCalls.gemini ?? 0} / {metrics?.aiCalls.cache ?? 0} /{" "}
                {metrics?.aiCalls.fallback ?? 0}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* User Management */}
      <Card>
        <CardHeader>
          <CardTitle>Quản lý tài khoản</CardTitle>
          <CardDescription>
            Phân quyền vai trò hoặc tạm khóa / mở khóa tài khoản người dùng.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-left text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  <th className="py-2.5 pr-4">Người dùng</th>
                  <th className="py-2.5 pr-4">Email</th>
                  <th className="py-2.5 pr-4">Vai trò</th>
                  <th className="py-2.5 pr-4">Trạng thái</th>
                  <th className="py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {users.map((u) => (
                  <tr key={u.id} className="transition-colors hover:bg-surface-sunken/35">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={u.fullName}
                          size="sm"
                          tone={u.role === "admin" ? "warm" : "primary"}
                        />
                        <span className="font-semibold whitespace-nowrap text-foreground">
                          {u.fullName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">{u.email}</td>
                    <td className="py-3 pr-4">
                      <Select
                        value={u.role}
                        items={{
                          owner: "Chủ hộ",
                          member: "Thành viên",
                          admin: "Quản trị viên",
                        }}
                        onValueChange={(val) => {
                          if (!val) return;
                          updateUser(u.id, {
                            role: val as "owner" | "member" | "admin",
                          });
                        }}
                      >
                        <SelectTrigger
                          uiSize="sm"
                          className="w-36"
                          aria-label={`Vai trò của ${u.fullName}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="owner">Chủ hộ</SelectItem>
                          <SelectItem value="member">Thành viên</SelectItem>
                          <SelectItem value="admin">Quản trị viên</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={u.isActive ? "success" : "danger"}>
                        {u.isActive ? "Hoạt động" : "Đã khóa"}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        size="sm"
                        variant={u.isActive ? "outline" : "secondary"}
                        onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                      >
                        {u.isActive ? "Khóa" : "Mở khóa"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Category Management */}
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
            <Button type="submit" className="sm:col-span-2" disabled={creatingCat}>
              <Plus className="h-4 w-4" />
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
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle">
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
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Xóa danh mục ${c.name}`}
                      onClick={() => setDeleteCat(c)}
                      className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Dialog: Sửa danh mục */}
      <Dialog open={editCat !== null} onOpenChange={(open) => !open && setEditCat(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sửa danh mục thực phẩm</DialogTitle>
            <DialogDescription>
              Cập nhật tên, mẹo bảo quản và số ngày hạn dùng mặc định.
            </DialogDescription>
          </DialogHeader>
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
              <Button type="submit" disabled={savingCat}>
                {savingCat ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: Xác nhận xóa danh mục */}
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
    </div>
  );
}
