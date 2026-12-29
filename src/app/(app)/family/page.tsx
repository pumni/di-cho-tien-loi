"use client";

import { Check, Copy, KeyRound, UserPlus, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

interface FamilyData {
  household: { id: string; name: string };
  members: Array<{
    userId: string;
    fullName: string;
    email: string;
    role: string;
  }>;
  invites: Array<{ id: string; code: string; expiresAt: string }>;
}

const roleLabelMap: Record<string, string> = {
  owner: "Chủ hộ",
  member: "Thành viên",
  admin: "Quản trị viên",
};

export default function FamilyPage() {
  const [data, setData] = useState<FamilyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/family");
      if (!res.ok) return;
      const json = await res.json();
      setData(json.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createInvite() {
    setCreatingInvite(true);
    try {
      const res = await fetch("/api/family/invites", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã tạo mã mời mới", `Mã mời: ${json.data.code}`);
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể tạo mã mời.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setCreatingInvite(false);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Đã sao chép mã mời ${code}`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.error("Không thể sao chép tự động, vui lòng bôi đen để copy.");
    }
  }

  async function joinHousehold(e: React.FormEvent) {
    e.preventDefault();
    setJoining(true);
    try {
      const res = await fetch("/api/family/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: joinCode.trim() }),
      });
      const json = await res.json();
      if (res.ok) {
        setJoinCode("");
        toast.success("Đã tham gia nhóm gia đình thành công!");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Mã mời không hợp lệ.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhóm gia đình"
        description={
          data?.household?.name
            ? `Nhóm hiện tại: ${data.household.name}. Mời người thân cùng quản lý đi chợ và tủ lạnh.`
            : "Quản lý thành viên chia sẻ danh sách mua sắm và tồn kho tủ lạnh."
        }
        action={
          <Button onClick={createInvite} disabled={creatingInvite}>
            <UserPlus className="h-4 w-4" />
            {creatingInvite ? "Đang tạo..." : "Tạo mã mời"}
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Thành viên ({data?.members.length ?? 0})</CardTitle>
            <CardDescription>
              Mọi thành viên đều xem và cập nhật chung tủ lạnh & danh sách được chia sẻ.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2.5">
                {[1, 2].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : (data?.members ?? []).length === 0 ? (
              <EmptyState
                compact
                icon={Users}
                title="Chưa có thành viên nào"
                description="Tạo mã mời để gửi cho người thân tham gia."
              />
            ) : (
              <ul className="space-y-2">
                {(data?.members ?? []).map((m) => (
                  <li
                    key={m.userId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-sunken/40 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar
                        name={m.fullName}
                        size="md"
                        tone={m.role === "owner" ? "primary" : "warm"}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {m.fullName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                      </div>
                    </div>
                    <Badge variant={m.role === "owner" ? "success" : "default"}>
                      {roleLabelMap[m.role] ?? m.role}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Mã mời đang hiệu lực</CardTitle>
              <CardDescription>Chạm nút sao chép để gửi nhanh cho thành viên mới.</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-14 w-full rounded-xl" />
              ) : (data?.invites ?? []).length === 0 ? (
                <EmptyState
                  compact
                  icon={KeyRound}
                  title="Chưa có mã mời nào"
                  description="Nhấn “Tạo mã mời” ở góc trên để tạo mã mới."
                />
              ) : (
                <ul className="space-y-2">
                  {(data?.invites ?? []).map((inv) => {
                    const isCopied = copiedCode === inv.code;
                    return (
                      <li
                        key={inv.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-sunken/70 px-3.5 py-2.5"
                      >
                        <div>
                          <span className="font-mono text-base font-bold tracking-[0.14em] text-foreground">
                            {inv.code}
                          </span>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            HSD: {new Date(inv.expiresAt).toLocaleDateString("vi-VN")}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyCode(inv.code)}
                          aria-label={`Sao chép mã mời ${inv.code}`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-success" />
                              Đã copy
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Sao chép
                            </>
                          )}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tham gia nhóm bằng mã mời</CardTitle>
              <CardDescription>
                Nhập mã mời được chủ hộ khác gửi cho bạn để chuyển sang nhóm đó.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={joinHousehold} className="space-y-2.5">
                <Label htmlFor="family-join-code" className="sr-only">
                  Mã mời gia đình
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="family-join-code"
                    placeholder="Nhập mã mời (vd: A1B2C3D4)"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    className="font-mono tracking-wider uppercase"
                    required
                  />
                  <Button type="submit" variant="secondary" disabled={joining}>
                    {joining ? "Đang gửi..." : "Tham gia"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
