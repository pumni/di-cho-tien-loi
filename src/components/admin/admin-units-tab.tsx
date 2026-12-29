"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { type AdminUnitConversion, type AdminUnitItem, DIMENSION_LABEL } from "./types";

export function AdminUnitsTab({
  units,
  conversions,
  onReload,
}: {
  units: AdminUnitItem[];
  conversions: AdminUnitConversion[];
  onReload: () => Promise<void>;
}) {
  const [unitCode, setUnitCode] = useState("");
  const [unitLabel, setUnitLabel] = useState("");
  const [unitDimension, setUnitDimension] = useState<"mass" | "volume" | "count">("count");
  const [creatingUnit, setCreatingUnit] = useState(false);

  const [editTarget, setEditTarget] = useState<AdminUnitItem | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editDimension, setEditDimension] = useState<"mass" | "volume" | "count">("count");
  const [savingUnit, setSavingUnit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUnitItem | null>(null);

  const [convFromId, setConvFromId] = useState("");
  const [convToId, setConvToId] = useState("");
  const [convFactor, setConvFactor] = useState("1000");
  const [savingConv, setSavingConv] = useState(false);

  useEffect(() => {
    if (units.length >= 2) {
      if (!convFromId) setConvFromId(units[0].id);
      if (!convToId) setConvToId(units[1].id);
    }
  }, [units, convFromId, convToId]);

  async function createUnit(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUnit(true);
    try {
      const res = await fetch("/api/admin/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: unitCode.trim(),
          label: unitLabel.trim(),
          dimension: unitDimension,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setUnitCode("");
        setUnitLabel("");
        setUnitDimension("count");
        toast.success("Đã thêm đơn vị tính mới.");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm đơn vị tính.");
      }
    } finally {
      setCreatingUnit(false);
    }
  }

  function openEditUnit(unit: AdminUnitItem) {
    setEditTarget(unit);
    setEditLabel(unit.label);
    setEditDimension(unit.dimension);
  }

  async function saveEditUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSavingUnit(true);
    try {
      const res = await fetch(`/api/admin/units/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: editLabel.trim(), dimension: editDimension }),
      });
      const json = await res.json();
      if (res.ok) {
        setEditTarget(null);
        toast.success("Đã cập nhật đơn vị tính.");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật đơn vị.");
      }
    } finally {
      setSavingUnit(false);
    }
  }

  async function saveConversion(e: React.FormEvent) {
    e.preventDefault();
    if (!convFromId || !convToId) return;
    setSavingConv(true);
    try {
      const res = await fetch("/api/admin/units/conversions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromUnitId: convFromId,
          toUnitId: convToId,
          factor: Number(convFactor),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã lưu quy tắc quy đổi đơn vị.");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể lưu quy tắc quy đổi.");
      }
    } finally {
      setSavingConv(false);
    }
  }

  async function deleteConversion(fromUnitId: string, toUnitId: string) {
    const res = await fetch(
      `/api/admin/units/conversions?fromUnitId=${encodeURIComponent(fromUnitId)}&toUnitId=${encodeURIComponent(toUnitId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Đã xóa quy tắc quy đổi.");
      await onReload();
    } else {
      toast.error("Không thể xóa quy tắc quy đổi.");
    }
  }

  async function confirmDeleteUnit() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/units/${deleteTarget.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      setDeleteTarget(null);
      toast.success("Đã xóa đơn vị tính.");
      await onReload();
    } else {
      setDeleteTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa đơn vị tính.");
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Quản lý đơn vị tính &amp; quy đổi</CardTitle>
          <CardDescription>
            Các đơn vị chuẩn dùng cho tủ lạnh, danh sách mua sắm và công thức nấu ăn.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={createUnit}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
          >
            <Input
              className="sm:col-span-3"
              aria-label="Mã đơn vị"
              placeholder="Mã (vd: chai)"
              required
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
            />
            <Input
              className="sm:col-span-4"
              aria-label="Nhãn hiển thị"
              placeholder="Nhãn hiển thị (vd: chai)"
              required
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
            />
            <Select
              value={unitDimension}
              items={{ mass: "Khối lượng", volume: "Thể tích", count: "Đếm" }}
              onValueChange={(val) => {
                if (val) setUnitDimension(val as "mass" | "volume" | "count");
              }}
            >
              <SelectTrigger className="sm:col-span-3" aria-label="Nhóm đo lường">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mass">Khối lượng</SelectItem>
                <SelectItem value="volume">Thể tích</SelectItem>
                <SelectItem value="count">Đếm</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" className="sm:col-span-2" disabled={creatingUnit}>
              <Plus className="size-4" />
              Thêm
            </Button>
          </form>

          <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle">
            {units.map((u) => (
              <li
                key={u.id}
                className="flex items-center justify-between gap-3 bg-card px-4 py-3 hover:bg-surface-sunken/35"
              >
                <div className="flex items-center gap-3">
                  <span className="rounded-lg bg-surface-sunken px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                    {u.code}
                  </span>
                  <span className="text-sm font-medium text-foreground">{u.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="muted">{DIMENSION_LABEL[u.dimension] ?? u.dimension}</Badge>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Sửa đơn vị ${u.label}`}
                    onClick={() => openEditUnit(u)}
                  >
                    <Pencil className="size-4 text-muted-foreground" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Xóa đơn vị ${u.label}`}
                    onClick={() => setDeleteTarget(u)}
                    className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>

          <div className="space-y-3 border-t border-border-subtle pt-4">
            <h4 className="text-xs font-semibold text-muted-foreground">Quy tắc quy đổi đơn vị</h4>
            <form
              onSubmit={saveConversion}
              className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
            >
              <Select
                value={convFromId}
                items={units.map((u) => ({
                  value: u.id,
                  label: `${u.code} (${DIMENSION_LABEL[u.dimension] ?? u.dimension})`,
                }))}
                onValueChange={(val) => {
                  if (val) setConvFromId(val);
                }}
              >
                <SelectTrigger className="sm:col-span-4" aria-label="Đơn vị gốc">
                  <SelectValue placeholder="Từ đơn vị..." />
                </SelectTrigger>
                <SelectContent>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.code} ({DIMENSION_LABEL[u.dimension] ?? u.dimension})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={convToId}
                items={units.map((u) => ({
                  value: u.id,
                  label: `${u.code} (${DIMENSION_LABEL[u.dimension] ?? u.dimension})`,
                }))}
                onValueChange={(val) => {
                  if (val) setConvToId(val);
                }}
              >
                <SelectTrigger className="sm:col-span-4" aria-label="Đơn vị đích">
                  <SelectValue placeholder="Sang đơn vị..." />
                </SelectTrigger>
                <SelectContent>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.code} ({DIMENSION_LABEL[u.dimension] ?? u.dimension})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="sm:col-span-2"
                type="number"
                step="any"
                min="0.000001"
                aria-label="Hệ số quy đổi"
                placeholder="Hệ số"
                required
                value={convFactor}
                onChange={(e) => setConvFactor(e.target.value)}
              />
              <Button
                type="submit"
                className="sm:col-span-2"
                disabled={savingConv || !convFromId || !convToId}
              >
                <Plus className="size-4" />
                Lưu
              </Button>
            </form>

            {conversions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {conversions.map((c) => (
                  <div
                    key={`${c.fromUnitId}-${c.toUnitId}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-secondary/60 py-1 pr-1.5 pl-3 text-xs font-medium text-foreground tabular-nums"
                  >
                    <span>
                      1 {c.fromCode} = {c.factor} {c.toCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteConversion(c.fromUnitId, c.toUnitId)}
                      aria-label={`Xóa quy đổi ${c.fromCode} sang ${c.toCode}`}
                      className="cursor-pointer rounded-full p-0.5 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={editTarget !== null} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa đơn vị tính</DialogTitle>
            <DialogDescription>
              {editTarget ? `Mã đơn vị: ${editTarget.code}` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditUnit} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-unit-label">Nhãn hiển thị</Label>
                <Input
                  id="edit-unit-label"
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-unit-dim">Nhóm đo lường</Label>
                <Select
                  value={editDimension}
                  items={{ mass: "Khối lượng", volume: "Thể tích", count: "Đếm" }}
                  onValueChange={(val) => {
                    if (val) setEditDimension(val as "mass" | "volume" | "count");
                  }}
                >
                  <SelectTrigger id="edit-unit-dim">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mass">Khối lượng</SelectItem>
                    <SelectItem value="volume">Thể tích</SelectItem>
                    <SelectItem value="count">Đếm</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingUnit}>
                  {savingUnit ? "Đang lưu..." : "Lưu thay đổi"}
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
            <AlertDialogTitle>Xóa đơn vị tính?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa đơn vị &ldquo;{deleteTarget?.label}&rdquo;? Thao tác sẽ bị từ
              chối nếu đơn vị đang được tham chiếu.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteUnit}>Xóa đơn vị</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
