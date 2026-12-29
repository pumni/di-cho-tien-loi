"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  KpiValue,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ variant: "success" | "danger"; text: string } | null>(
    null
  );

  const [catName, setCatName] = useState("");
  const [catTip, setCatTip] = useState("");
  const [catDays, setCatDays] = useState("7");

  const [editCat, setEditCat] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");
  const [editTip, setEditTip] = useState("");
  const [editDays, setEditDays] = useState("7");
  const [deleteCat, setDeleteCat] = useState<Category | null>(null);

  const load = useCallback(async () => {
    try {
      const [mRes, uRes, cRes] = await Promise.all([
        fetch("/api/admin/metrics"),
        fetch("/api/admin/users"),
        fetch("/api/admin/categories"),
      ]);
      if (mRes.status === 403 || uRes.status === 403) {
        setError("Bạn không có quyền truy cập trang quản trị (cần vai trò admin).");
        return;
      }
      const [mJson, uJson, cJson] = await Promise.all([
        mRes.json(),
        uRes.json(),
        cRes.json(),
      ]);
      setMetrics(mJson.data);
      setUsers(uJson.data);
      setCategories(cJson.data ?? []);
    } catch {
      setError("Không thể tải dữ liệu quản trị.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function updateUser(
    id: string,
    payload: { role?: "owner" | "member" | "admin"; isActive?: boolean }
  ) {
    setMsg(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...payload }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg({ variant: "success", text: "Đã cập nhật tài khoản người dùng." });
      await load();
    } else {
      setMsg({
        variant: "danger",
        text: json?.error?.message ?? "Không thể cập nhật tài khoản.",
      });
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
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
      setMsg({ variant: "success", text: "Đã thêm danh mục thực phẩm mới." });
      await load();
    } else {
      setMsg({
        variant: "danger",
        text: json?.error?.message ?? "Không thể thêm danh mục.",
      });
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
    setMsg(null);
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
      setMsg({ variant: "success", text: "Đã cập nhật danh mục thực phẩm." });
      await load();
    } else {
      setMsg({
        variant: "danger",
        text: json?.error?.message ?? "Không thể cập nhật danh mục.",
      });
    }
  }

  async function confirmDeleteCategory() {
    if (!deleteCat) return;
    setMsg(null);
    const res = await fetch(`/api/admin/categories/${deleteCat.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      setDeleteCat(null);
      setMsg({ variant: "success", text: "Đã xóa danh mục thực phẩm." });
      await load();
    } else {
      setDeleteCat(null);
      setMsg({
        variant: "danger",
        text:
          json?.error?.message ??
          "Không thể xóa danh mục (có thể đang được thực phẩm tham chiếu).",
      });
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

      {msg && <Alert variant={msg.variant}>{msg.text}</Alert>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Tổng User</CardTitle></CardHeader>
          <CardContent><KpiValue>{metrics?.totalUsers ?? 0}</KpiValue></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Lô thực phẩm</CardTitle></CardHeader>
          <CardContent><KpiValue>{metrics?.totalFridgeItems ?? 0}</KpiValue></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Công thức nền</CardTitle></CardHeader>
          <CardContent><KpiValue>{metrics?.totalRecipes ?? 0}</KpiValue></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Lượt AI (G / C / FB)</CardTitle></CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums">
              {metrics?.aiCalls.gemini ?? 0} / {metrics?.aiCalls.cache ?? 0} /{" "}
              {metrics?.aiCalls.fallback ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* User Management */}
      <Card>
        <CardHeader>
          <CardTitle>Quản lý tài khoản</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-4">Họ tên</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Vai trò</th>
                <th className="py-2 pr-4">Trạng thái</th>
                <th className="py-2">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 font-medium">{u.fullName}</td>
                  <td className="py-2.5 pr-4 text-muted-foreground">{u.email}</td>
                  <td className="py-2.5 pr-4">
                    <Select
                      uiSize="sm"
                      className="w-32"
                      value={u.role}
                      onChange={(e) =>
                        updateUser(u.id, {
                          role: e.target.value as "owner" | "member" | "admin",
                        })
                      }
                    >
                      <option value="owner">owner</option>
                      <option value="member">member</option>
                      <option value="admin">admin</option>
                    </Select>
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={u.isActive ? "success" : "danger"}>
                      {u.isActive ? "Hoạt động" : "Đã khóa"}
                    </Badge>
                  </td>
                  <td className="py-2.5">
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
        </CardContent>
      </Card>

      {/* Category Management */}
      <Card>
        <CardHeader>
          <CardTitle>Quản lý danh mục thực phẩm chuẩn</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={createCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <Input
              className="sm:col-span-3"
              placeholder="Tên danh mục..."
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
            <Input
              className="sm:col-span-5"
              placeholder="Gợi ý bảo quản tối ưu..."
              required
              value={catTip}
              onChange={(e) => setCatTip(e.target.value)}
            />
            <Input
              className="sm:col-span-2"
              type="number"
              min={1}
              max={365}
              required
              value={catDays}
              onChange={(e) => setCatDays(e.target.value)}
              title="Hạn dùng mặc định (ngày)"
            />
            <Button type="submit" className="sm:col-span-2">
              <Plus className="h-4 w-4" />
              Thêm
            </Button>
          </form>

          <ul className="divide-y divide-border text-sm">
            {categories.map((c) => (
              <li
                key={c.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.storageTip}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="muted">Mặc định {c.defaultShelfLifeDays} ngày</Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Sửa danh mục ${c.name}`}
                    onClick={() => openEditCategory(c)}
                  >
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Xóa danh mục ${c.name}`}
                    onClick={() => setDeleteCat(c)}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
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
          <form onSubmit={saveEditCategory} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Tên danh mục</label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Gợi ý bảo quản tối ưu</label>
              <Textarea
                value={editTip}
                onChange={(e) => setEditTip(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Hạn dùng mặc định (ngày)</label>
              <Input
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
              <Button type="submit">Lưu thay đổi</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: Xác nhận xóa danh mục */}
      <AlertDialog
        open={deleteCat !== null}
        onOpenChange={(open) => !open && setDeleteCat(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa danh mục thực phẩm?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa danh mục &ldquo;{deleteCat?.name}&rdquo;? Thao tác có
              thể bị từ chối nếu đang có thực phẩm sử dụng danh mục này.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteCategory}>
              Xóa danh mục
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
