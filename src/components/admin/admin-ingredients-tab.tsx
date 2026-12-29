"use client";

import { CheckCircle2, Eye, Pencil, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { AdminCategory, AdminIngredient, AdminUnitItem } from "./types";

export function AdminIngredientsTab({
  ingredients,
  categories,
  units,
  statusFilter,
  setStatusFilter,
  onReload,
}: {
  ingredients: AdminIngredient[];
  categories: AdminCategory[];
  units: AdminUnitItem[];
  statusFilter: "all" | "pending" | "verified";
  setStatusFilter: (v: "all" | "pending" | "verified") => void;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [reviewTarget, setReviewTarget] = useState<AdminIngredient | null>(null);

  const [ingName, setIngName] = useState("");
  const [ingCatId, setIngCatId] = useState("");
  const [ingUnitId, setIngUnitId] = useState("");
  const [ingAliases, setIngAliases] = useState("");
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState<AdminIngredient | null>(null);
  const [editName, setEditName] = useState("");
  const [editCatId, setEditCatId] = useState("");
  const [editUnitId, setEditUnitId] = useState("");
  const [editAliases, setEditAliases] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminIngredient | null>(null);

  useEffect(() => {
    if (categories.length > 0 && !ingCatId) setIngCatId(categories[0].id);
    if (units.length > 0 && !ingUnitId) setIngUnitId(units[0].id);
  }, [categories, units, ingCatId, ingUnitId]);

  const pendingCount = useMemo(
    () => ingredients.filter((i) => !i.isVerified).length,
    [ingredients]
  );

  const visibleIngredients = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return [...ingredients]
      .filter((ing) => {
        if (statusFilter === "pending" && ing.isVerified) return false;
        if (statusFilter === "verified" && !ing.isVerified) return false;
        if (!kw) return true;
        return (
          ing.name.toLowerCase().includes(kw) ||
          ing.categoryName.toLowerCase().includes(kw) ||
          ing.aliases.some((a) => a.toLowerCase().includes(kw))
        );
      })
      .sort((a, b) => {
        if (a.isVerified !== b.isVerified) return a.isVerified ? 1 : -1;
        return a.name.localeCompare(b.name, "vi");
      });
  }, [ingredients, search, statusFilter]);

  async function createIngredient(e: React.FormEvent) {
    e.preventDefault();
    if (!ingCatId || !ingUnitId) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ingName.trim(),
          categoryId: ingCatId,
          defaultUnitId: ingUnitId,
          aliases: ingAliases
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          isVerified: true,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setIngName("");
        setIngAliases("");
        toast.success("Đã thêm nguyên liệu chuẩn.");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm nguyên liệu.");
      }
    } finally {
      setCreating(false);
    }
  }

  function openEditIngredient(ing: AdminIngredient) {
    setEditTarget(ing);
    setEditName(ing.name);
    setEditCatId(ing.categoryId);
    setEditUnitId(ing.defaultUnitId);
    setEditAliases(ing.aliases.join(", "));
  }

  async function saveEditIngredient(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      const nextAliases = editAliases
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/admin/ingredients/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          categoryId: editCatId,
          defaultUnitId: editUnitId,
          aliases: nextAliases,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        if (reviewTarget?.id === editTarget.id) {
          const nextCat = categories.find((c) => c.id === editCatId);
          const nextUnit = units.find((u) => u.id === editUnitId);
          setReviewTarget({
            ...reviewTarget,
            name: editName.trim(),
            categoryId: editCatId,
            categoryName: nextCat?.name ?? reviewTarget.categoryName,
            defaultUnitId: editUnitId,
            defaultUnitLabel: nextUnit?.label ?? reviewTarget.defaultUnitLabel,
            aliases: nextAliases,
          });
        }
        setEditTarget(null);
        toast.success("Đã cập nhật nguyên liệu chuẩn.");
        await onReload();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật nguyên liệu.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleIngredientVerified(ing: AdminIngredient) {
    const res = await fetch(`/api/admin/ingredients/${ing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isVerified: !ing.isVerified }),
    });
    if (res.ok) {
      toast.success(
        !ing.isVerified
          ? `Đã xác minh nguyên liệu "${ing.name}".`
          : `Đã chuyển "${ing.name}" về trạng thái chờ xác minh.`
      );
      if (reviewTarget?.id === ing.id) {
        setReviewTarget({ ...reviewTarget, isVerified: !ing.isVerified });
      }
      await onReload();
    } else {
      toast.error("Không thể cập nhật trạng thái xác minh.");
    }
  }

  async function confirmDeleteIngredient() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/ingredients/${deleteTarget.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      if (reviewTarget?.id === deleteTarget.id) setReviewTarget(null);
      setDeleteTarget(null);
      toast.success(`Đã xóa nguyên liệu "${deleteTarget.name}".`);
      await onReload();
    } else {
      setDeleteTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa nguyên liệu.");
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Quản lý nguyên liệu chuẩn ({ingredients.length})</CardTitle>
          <CardDescription>
            Dùng để tự động phân loại nguyên liệu thiếu sang đúng danh mục khi tạo danh sách mua
            sắm.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={createIngredient}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
          >
            <Input
              className="sm:col-span-3"
              aria-label="Tên nguyên liệu chuẩn"
              placeholder="Tên nguyên liệu..."
              required
              value={ingName}
              onChange={(e) => setIngName(e.target.value)}
            />
            <Select
              value={ingCatId}
              items={categories.map((c) => ({ value: c.id, label: c.name }))}
              onValueChange={(val) => {
                if (val) setIngCatId(val);
              }}
            >
              <SelectTrigger className="sm:col-span-3" aria-label="Danh mục nguyên liệu">
                <SelectValue placeholder="Danh mục" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={ingUnitId}
              items={units.map((u) => ({ value: u.id, label: u.label }))}
              onValueChange={(val) => {
                if (val) setIngUnitId(val);
              }}
            >
              <SelectTrigger className="sm:col-span-2" aria-label="Đơn vị mặc định">
                <SelectValue placeholder="Đơn vị" />
              </SelectTrigger>
              <SelectContent>
                {units.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              className="sm:col-span-2"
              aria-label="Tên gọi khác"
              placeholder="Alias (phẩy)"
              value={ingAliases}
              onChange={(e) => setIngAliases(e.target.value)}
            />
            <Button type="submit" className="sm:col-span-2" disabled={creating}>
              <Plus className="size-4" />
              Thêm
            </Button>
          </form>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                aria-label="Tìm nguyên liệu chuẩn"
                placeholder="Lọc nguyên liệu theo tên, danh mục hoặc alias..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "all", label: `Tất cả (${ingredients.length})` },
                  { key: "pending", label: `Chờ xác minh (${pendingCount})` },
                  {
                    key: "verified",
                    label: `Đã xác minh (${ingredients.length - pendingCount})`,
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

          {visibleIngredients.length === 0 ? (
            <EmptyState
              compact
              icon={ShieldCheck}
              title={
                statusFilter === "pending"
                  ? "Không còn nguyên liệu chờ xác minh"
                  : "Không tìm thấy nguyên liệu phù hợp"
              }
              description={
                statusFilter === "pending"
                  ? "Tất cả nguyên liệu chuẩn trong danh mục đều đã được xác minh."
                  : "Thử xóa bộ lọc hoặc tìm bằng từ khóa khác."
              }
            />
          ) : (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle">
              {visibleIngredients.map((ing) => (
                <li
                  key={ing.id}
                  className={cn(
                    "flex flex-col gap-2 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
                    ing.isVerified
                      ? "bg-card hover:bg-surface-sunken/35"
                      : "bg-warning-subtle/35 hover:bg-warning-subtle/55"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setReviewTarget(ing)}
                    className="group flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left outline-none"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        ing.isVerified ? "bg-success/60" : "bg-warning"
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary group-hover:underline">
                          {ing.name}
                        </p>
                        <Badge variant={ing.isVerified ? "success" : "warning"}>
                          {ing.isVerified ? "Đã xác minh" : "Chờ xác minh"}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {ing.categoryName} · Đơn vị chuẩn: {ing.defaultUnitLabel}
                        {ing.aliases.length > 0 ? ` · ${ing.aliases.length} alias` : ""}
                        <span className="ml-2 hidden text-[11px] text-primary/80 sm:inline">
                          · Bấm để xem chi tiết
                        </span>
                      </p>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5 pl-4 sm:pl-0">
                    <Button
                      size="sm"
                      variant={ing.isVerified ? "outline" : "default"}
                      onClick={() =>
                        ing.isVerified ? toggleIngredientVerified(ing) : setReviewTarget(ing)
                      }
                    >
                      {ing.isVerified ? (
                        "Bỏ xác minh"
                      ) : (
                        <>
                          <Eye className="size-3.5" />
                          Xem &amp; xác minh
                        </>
                      )}
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Sửa nguyên liệu ${ing.name}`}
                      onClick={() => openEditIngredient(ing)}
                    >
                      <Pencil className="size-4 text-muted-foreground" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Xóa nguyên liệu ${ing.name}`}
                      onClick={() => setDeleteTarget(ing)}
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

      <Dialog open={editTarget !== null} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa nguyên liệu chuẩn</DialogTitle>
            <DialogDescription>Cập nhật tên, danh mục, đơn vị mặc định và alias.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditIngredient} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-ing-name">Tên nguyên liệu</Label>
                <Input
                  id="edit-ing-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-ing-cat">Danh mục</Label>
                  <Select
                    value={editCatId}
                    items={categories.map((c) => ({ value: c.id, label: c.name }))}
                    onValueChange={(val) => {
                      if (val) setEditCatId(val);
                    }}
                  >
                    <SelectTrigger id="edit-ing-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-ing-unit">Đơn vị chuẩn</Label>
                  <Select
                    value={editUnitId}
                    items={units.map((u) => ({ value: u.id, label: u.label }))}
                    onValueChange={(val) => {
                      if (val) setEditUnitId(val);
                    }}
                  >
                    <SelectTrigger id="edit-ing-unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {units.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-ing-aliases">Tên gọi khác (cách nhau dấu phẩy)</Label>
                <Input
                  id="edit-ing-aliases"
                  value={editAliases}
                  onChange={(e) => setEditAliases(e.target.value)}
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
            <AlertDialogTitle>Xóa nguyên liệu chuẩn?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa &ldquo;{deleteTarget?.name}&rdquo; khỏi danh mục nguyên liệu
              chuẩn?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteIngredient}>Xóa nguyên liệu</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={reviewTarget !== null} onOpenChange={(open) => !open && setReviewTarget(null)}>
        <SheetContent side="right" className="max-w-lg">
          {reviewTarget && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <Badge variant={reviewTarget.isVerified ? "success" : "warning"}>
                    {reviewTarget.isVerified ? "Đã xác minh" : "Chờ xác minh"}
                  </Badge>
                  <Badge variant="muted">{reviewTarget.categoryName}</Badge>
                </div>
                <SheetTitle className="text-xl">{reviewTarget.name}</SheetTitle>
                <SheetDescription>
                  Kiểm tra danh mục, đơn vị mặc định và tên gọi khác (alias) trước khi xác minh.
                </SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border-subtle bg-surface-sunken/50 p-4 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      Tên chuẩn hóa (khớp AI)
                    </dt>
                    <dd className="mt-1 font-mono text-xs font-semibold text-foreground">
                      {reviewTarget.normalizedName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">Đơn vị mặc định</dt>
                    <dd className="mt-1 font-semibold text-foreground">
                      {reviewTarget.defaultUnitLabel}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Danh mục phân loại
                    </dt>
                    <dd className="mt-1 font-semibold text-foreground">
                      {reviewTarget.categoryName}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    Tên gọi khác / Alias ({reviewTarget.aliases.length})
                  </h4>
                  {reviewTarget.aliases.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Chưa có tên gọi khác. Bạn có thể bấm Chỉnh sửa để bổ sung alias giúp AI và bộ
                      lọc khớp chính xác hơn.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {reviewTarget.aliases.map((alias) => (
                        <Badge key={alias} variant="default">
                          {alias}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <Alert variant={reviewTarget.isVerified ? "success" : "warning"}>
                  <ShieldCheck className="size-4 shrink-0" />
                  <span className="text-xs">
                    {reviewTarget.isVerified
                      ? "Nguyên liệu đã xác minh đang được dùng để tự động phân loại danh sách mua sắm và đối chiếu tồn kho."
                      : "Kiểm tra kỹ tránh trùng lặp với nguyên liệu đã có và đảm bảo đúng danh mục trước khi bấm Xác minh."}
                  </span>
                </Alert>

                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  <Button
                    className="flex-1"
                    variant={reviewTarget.isVerified ? "outline" : "default"}
                    onClick={() => toggleIngredientVerified(reviewTarget)}
                  >
                    <CheckCircle2 className="size-4" />
                    {reviewTarget.isVerified ? "Bỏ xác minh" : "Xác minh nguyên liệu"}
                  </Button>
                  <Button variant="outline" onClick={() => openEditIngredient(reviewTarget)}>
                    <Pencil className="size-4" />
                    Sửa
                  </Button>
                  <Button
                    variant="outline"
                    className="border-destructive/25 text-destructive hover:bg-destructive-subtle"
                    onClick={() => setDeleteTarget(reviewTarget)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
