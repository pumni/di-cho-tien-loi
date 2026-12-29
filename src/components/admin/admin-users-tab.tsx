"use client";

import { Pencil, Trash2, UserPlus } from "lucide-react";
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
import { Avatar } from "@/components/ui/avatar";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import type { AdminUser } from "./types";

export function AdminUsersTab({
  users,
  loading,
  currentUserId,
  onReload,
}: {
  users: AdminUser[];
  loading: boolean;
  currentUserId: string | null;
  onReload: () => Promise<void>;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"owner" | "member" | "admin">("owner");
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(`Đã tạo tài khoản ${newEmail.trim()}.`);
        setCreateOpen(false);
        setNewName("");
        setNewEmail("");
        setNewPassword("");
        setNewRole("owner");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể tạo tài khoản.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setCreating(false);
    }
  }

  function openEditUser(user: AdminUser) {
    setEditTarget(user);
    setEditName(user.fullName);
    setEditPassword("");
  }

  async function saveEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      const payload: { id: string; fullName: string; password?: string } = {
        id: editTarget.id,
        fullName: editName.trim(),
      };
      if (editPassword.trim()) payload.password = editPassword;
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(`Đã cập nhật tài khoản ${editTarget.email}.`);
        setEditTarget(null);
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật tài khoản.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSaving(false);
    }
  }

  async function updateUser(
    id: string,
    updates: { isActive?: boolean; role?: "owner" | "member" | "admin" }
  ) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...updates }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success("Đã cập nhật tài khoản.");
      await onReload();
    } else {
      toast.error(json?.error?.message ?? "Không thể cập nhật tài khoản.");
    }
  }

  async function confirmDeleteUser() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(deleteTarget.id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(`Đã xóa tài khoản ${deleteTarget.email}.`);
      setDeleteTarget(null);
      await onReload();
    } else {
      setDeleteTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa tài khoản.");
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Quản lý tài khoản</CardTitle>
            <CardDescription>
              Tạo mới, phân quyền vai trò, tạm khóa / mở khóa hoặc xóa tài khoản người dùng.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <UserPlus className="size-4" />
            Tạo tài khoản
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <ScrollArea orientation="horizontal">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border-subtle text-left text-xs font-medium text-muted-foreground">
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
                          items={{ owner: "Chủ hộ", member: "Thành viên", admin: "Quản trị viên" }}
                          onValueChange={(val) => {
                            if (!val) return;
                            updateUser(u.id, { role: val as "owner" | "member" | "admin" });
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
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Sửa tài khoản ${u.email}`}
                            title="Sửa họ tên / đặt lại mật khẩu"
                            onClick={() => openEditUser(u)}
                          >
                            <Pencil className="size-4 text-muted-foreground" />
                          </Button>
                          <Button
                            size="sm"
                            variant={u.isActive ? "outline" : "secondary"}
                            onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                          >
                            {u.isActive ? "Khóa" : "Mở khóa"}
                          </Button>
                          {u.id !== currentUserId && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Xóa tài khoản ${u.email}`}
                              onClick={() => setDeleteTarget(u)}
                              className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Tạo tài khoản mới</DialogTitle>
            <DialogDescription>
              Mật khẩu sẽ được băm bằng bcrypt trước khi lưu vào cơ sở dữ liệu.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={createUser} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="admin-user-name">Họ và tên</Label>
                <Input
                  id="admin-user-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-user-email">Email</Label>
                <Input
                  id="admin-user-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-user-pw">Mật khẩu (≥ 8 ký tự)</Label>
                  <Input
                    id="admin-user-pw"
                    type="password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-user-role">Vai trò</Label>
                  <Select
                    value={newRole}
                    items={{ owner: "Chủ hộ", member: "Thành viên", admin: "Quản trị viên" }}
                    onValueChange={(val) => {
                      if (val) setNewRole(val as "owner" | "member" | "admin");
                    }}
                  >
                    <SelectTrigger id="admin-user-role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="owner">Chủ hộ</SelectItem>
                      <SelectItem value="member">Thành viên</SelectItem>
                      <SelectItem value="admin">Quản trị viên</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? "Đang tạo..." : "Tạo tài khoản"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={editTarget !== null} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa tài khoản người dùng</DialogTitle>
            <DialogDescription>
              {editTarget
                ? `Email: ${editTarget.email}. Để trống mật khẩu nếu không muốn đặt lại.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditUser} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-user-name">Họ và tên</Label>
                <Input
                  id="edit-user-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-user-pw">Mật khẩu mới (tùy chọn, ≥ 8 ký tự)</Label>
                <Input
                  id="edit-user-pw"
                  type="password"
                  minLength={8}
                  placeholder="Để trống nếu giữ nguyên mật khẩu"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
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

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa tài khoản người dùng?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa tài khoản &ldquo;{deleteTarget?.email}&rdquo;? Hành động này
              không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteUser}>Xóa tài khoản</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
