"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input, Select } from "@/components/ui/primitives";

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
  const [msg, setMsg] = useState<string | null>(null);

  const [catName, setCatName] = useState("");
  const [catTip, setCatTip] = useState("");
  const [catDays, setCatDays] = useState("7");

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
    if (res.ok) {
      setMsg("Đã cập nhật tài khoản người dùng.");
      await load();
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
    if (res.ok) {
      setCatName("");
      setCatTip("");
      setCatDays("7");
      setMsg("Đã thêm danh mục thực phẩm mới.");
      await load();
    }
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Quản trị hệ thống</h1>
        <p className="text-sm text-muted-foreground">
          Quản lý tài khoản, danh mục thực phẩm chuẩn và giám sát thống kê AI (Gemini / Cache / Fallback).
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Tổng User</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{metrics?.totalUsers ?? 0}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Lô thực phẩm</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{metrics?.totalFridgeItems ?? 0}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Công thức nền</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{metrics?.totalRecipes ?? 0}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-muted-foreground">Lượt AI (G / C / FB)</CardTitle></CardHeader>
          <CardContent>
            <p className="text-xl font-bold">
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
                      className="h-8 w-32 text-xs"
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
              <li key={c.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.storageTip}</p>
                </div>
                <Badge variant="muted">Mặc định {c.defaultShelfLifeDays} ngày</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
