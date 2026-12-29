"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui/primitives";

interface FamilyData {
  household: { id: string; name: string };
  members: Array<{ userId: string; fullName: string; email: string; role: string }>;
  invites: Array<{ id: string; code: string; expiresAt: string }>;
}

export default function FamilyPage() {
  const [data, setData] = useState<FamilyData | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/family");
    if (!res.ok) return;
    const json = await res.json();
    setData(json.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createInvite() {
    setMsg(null);
    const res = await fetch("/api/family/invites", { method: "POST" });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Đã tạo mã mời: ${json.data.code}`);
      await load();
    } else {
      setMsg(json?.error?.message ?? "Không thể tạo mã mời.");
    }
  }

  async function joinHousehold(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/family/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: joinCode }),
    });
    const json = await res.json();
    if (res.ok) {
      setJoinCode("");
      setMsg("Đã tham gia nhóm gia đình thành công!");
      await load();
    } else {
      setMsg(json?.error?.message ?? "Mã mời không hợp lệ.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Nhóm gia đình</h1>
          <p className="text-sm text-muted-foreground">
            {data?.household?.name ?? "Quản lý thành viên chia sẻ danh sách mua sắm & tủ lạnh"}
          </p>
        </div>
        <Button onClick={createInvite}>
          <UserPlus className="h-4 w-4" />
          Tạo mã mời
        </Button>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Thành viên ({data?.members.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {(data?.members ?? []).map((m) => (
                <li key={m.userId} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{m.fullName}</p>
                    <p className="text-xs text-muted-foreground">{m.email}</p>
                  </div>
                  <Badge variant={m.role === "owner" ? "success" : "default"}>
                    {m.role === "owner" ? "Chủ hộ" : "Thành viên"}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Mã mời đang hiệu lực</CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.invites ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa có mã mời nào.</p>
              ) : (
                <ul className="space-y-2">
                  {(data?.invites ?? []).map((inv) => (
                    <li
                      key={inv.id}
                      className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm"
                    >
                      <span className="font-mono font-bold tracking-wider">{inv.code}</span>
                      <span className="text-xs text-muted-foreground">
                        HSD: {new Date(inv.expiresAt).toLocaleDateString("vi-VN")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tham gia nhóm bằng mã mời</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={joinHousehold} className="flex gap-2">
                <Input
                  placeholder="Nhập mã mời (vd: A1B2C3D4)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  required
                />
                <Button type="submit" variant="secondary">
                  Tham gia
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
