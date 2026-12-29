"use client";

import { Check, Copy, KeyRound, Trash2, UserPlus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import {
  type FamilyMember,
  useCreateFamilyInviteMutation,
  useCurrentUser,
  useFamily,
  useJoinFamilyMutation,
  useRemoveFamilyMemberMutation,
} from "@/hooks/queries/use-shared";
import { getApiErrorMessage } from "@/lib/api-client";

const roleLabelMap: Record<string, string> = {
  owner: "Chủ hộ",
  member: "Thành viên",
  admin: "Quản trị viên",
};

export default function FamilyPage() {
  const router = useRouter();
  const familyQuery = useFamily();
  const meQuery = useCurrentUser();
  const data = familyQuery.data ?? null;
  const loading = familyQuery.isPending || meQuery.isPending;
  const currentUserId = meQuery.data?.userId ?? null;
  const currentHouseholdRole = meQuery.data?.householdRole ?? null;
  const currentRole = meQuery.data?.role ?? null;
  const createInviteMutation = useCreateFamilyInviteMutation();
  const joinMutation = useJoinFamilyMutation();
  const removeMemberMutation = useRemoveFamilyMemberMutation();

  const [joinCode, setJoinCode] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<FamilyMember | null>(null);

  const canManageMembers = currentHouseholdRole === "owner" || currentRole === "admin";

  async function confirmRemoveMember() {
    if (!removeTarget) return;
    try {
      await removeMemberMutation.mutateAsync(removeTarget.userId);
      toast.success(`Đã gỡ ${removeTarget.fullName} khỏi nhóm gia đình.`);
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể gỡ thành viên."));
    } finally {
      setRemoveTarget(null);
    }
  }

  async function createInvite() {
    try {
      const invite = await createInviteMutation.mutateAsync();
      toast.success("Đã tạo mã mời mới", `Mã mời: ${invite.code}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể tạo mã mời."));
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
    try {
      await joinMutation.mutateAsync(joinCode.trim());
      setJoinCode("");
      toast.success("Đã tham gia nhóm gia đình thành công!");
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Mã mời không hợp lệ."));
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
          <Button onClick={createInvite} disabled={createInviteMutation.isPending}>
            <UserPlus className="size-4" />
            {createInviteMutation.isPending ? "Đang tạo..." : "Tạo mã mời"}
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
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={m.role === "owner" ? "success" : "default"}>
                        {roleLabelMap[m.role] ?? m.role}
                      </Badge>
                      {canManageMembers &&
                        m.userId !== data?.household?.ownerId &&
                        m.userId !== currentUserId && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Gỡ thành viên ${m.fullName}`}
                            title="Gỡ thành viên khỏi nhóm"
                            onClick={() => setRemoveTarget(m)}
                            className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                    </div>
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
                              <Check className="size-3.5 text-success" />
                              Đã copy
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5" />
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
                  <Button type="submit" variant="secondary" disabled={joinMutation.isPending}>
                    {joinMutation.isPending ? "Đang gửi..." : "Tham gia"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* AlertDialog: Xác nhận gỡ thành viên */}
      <AlertDialog
        open={removeTarget !== null}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Gỡ thành viên khỏi nhóm?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn gỡ &ldquo;{removeTarget?.fullName}&rdquo; khỏi nhóm gia đình? Người
              này sẽ không còn truy cập được tủ lạnh và danh sách chia sẻ của nhóm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemoveMember}>Gỡ thành viên</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
