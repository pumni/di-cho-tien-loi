"use client";

import {
  BookOpen,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Heart,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { cn, formatQuantity } from "@/lib/utils";

const ALLERGY_PRESETS = [
  "tôm",
  "cua",
  "hải sản",
  "đậu phộng",
  "sữa",
  "trứng",
  "gluten",
  "đậu nành",
];

function parseList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function toggleListToken(raw: string, token: string): string {
  const tokens = parseList(raw);
  const exists = tokens.some((t) => t.toLowerCase() === token.toLowerCase());
  const next = exists
    ? tokens.filter((t) => t.toLowerCase() !== token.toLowerCase())
    : [...tokens, token];
  return next.join(", ");
}

interface RecipeItem {
  id: string;
  title: string;
  description: string;
  instructions: string;
  prepMinutes: number;
  servings: number;
  cookCount: number;
  allergenTags: string[];
  isApproved: boolean;
  createdBy: string | null;
  isFavorite: boolean;
  isPopular?: boolean;
  matchedCount: number;
  matchRatio: number;
  ingredients: Array<{
    displayName: string;
    quantity: string;
    unitId: string;
    unitLabel: string;
  }>;
}

interface UnitOption {
  id: string;
  code: string;
  label: string;
}

interface CurrentUser {
  userId: string;
  role: string;
}

interface IngredientDraft {
  id: string;
  displayName: string;
  quantity: string;
  unitId: string;
}

export default function RecipesPage() {
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [units, setUnits] = useState<UnitOption[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [q, setQ] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [popularOnly, setPopularOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  // Detail Sheet
  const [detailTarget, setDetailTarget] = useState<RecipeItem | null>(null);

  // Create Dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [prepMinutes, setPrepMinutes] = useState("30");
  const [servings, setServings] = useState("2");
  const [allergenTagsInput, setAllergenTagsInput] = useState("");
  const [ingDrafts, setIngDrafts] = useState<IngredientDraft[]>([]);

  // Edit Dialog
  const [editTarget, setEditTarget] = useState<RecipeItem | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editPrep, setEditPrep] = useState("30");
  const [editServings, setEditServings] = useState("2");
  const [editAllergensInput, setEditAllergensInput] = useState("");
  const [editIngDrafts, setEditIngDrafts] = useState<IngredientDraft[]>([]);

  // Delete Dialog
  const [deleteTarget, setDeleteTarget] = useState<RecipeItem | null>(null);

  const loadMeta = useCallback(async () => {
    const [catRes, meRes] = await Promise.all([fetch("/api/catalog"), fetch("/api/auth/me")]);
    if (catRes.ok) {
      const catJson = await catRes.json();
      const loadedUnits: UnitOption[] = catJson.data?.units ?? [];
      setUnits(loadedUnits);
      if (loadedUnits.length > 0 && ingDrafts.length === 0) {
        setIngDrafts([
          { id: crypto.randomUUID(), displayName: "", quantity: "100", unitId: loadedUnits[0].id },
        ]);
      }
    }
    if (meRes.ok) {
      const meJson = await meRes.json();
      setCurrentUser(meJson.data ?? null);
    }
  }, [ingDrafts.length]);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (favoritesOnly) params.set("favoritesOnly", "true");
      if (popularOnly) params.set("popularOnly", "true");
      const res = await fetch(`/api/recipes?${params.toString()}`);
      if (!res.ok) return;
      const json = await res.json();
      setRecipes(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [q, favoritesOnly, popularOnly]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    load();
  }, [load]);

  function canManage(recipe: RecipeItem) {
    if (!currentUser) return false;
    return currentUser.role === "admin" || recipe.createdBy === currentUser.userId;
  }

  async function toggleFavorite(id: string) {
    const res = await fetch(`/api/recipes/${id}/favorite`, { method: "POST" });
    if (res.ok) {
      await load();
      if (detailTarget?.id === id) {
        setDetailTarget((prev) => (prev ? { ...prev, isFavorite: !prev.isFavorite } : null));
      }
    } else {
      toast.error("Không thể cập nhật yêu thích.");
    }
  }

  async function toggleApproval(recipe: RecipeItem) {
    const res = await fetch(`/api/recipes/${recipe.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isApproved: !recipe.isApproved }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(
        !recipe.isApproved
          ? `Đã duyệt công thức "${recipe.title}".`
          : `Đã chuyển "${recipe.title}" về trạng thái chờ duyệt.`
      );
      if (detailTarget?.id === recipe.id) {
        setDetailTarget((prev) => (prev ? { ...prev, isApproved: !recipe.isApproved } : null));
      }
      await load();
    } else {
      toast.error(json?.error?.message ?? "Không thể cập nhật trạng thái duyệt.");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const validIngs = ingDrafts.filter((i) => i.displayName.trim() && Number(i.quantity) > 0);
    if (validIngs.length === 0) {
      toast.error("Vui lòng nhập ít nhất 1 nguyên liệu hợp lệ.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          instructions,
          prepMinutes: Number(prepMinutes),
          servings: Number(servings),
          allergenTags: parseList(allergenTagsInput),
          ingredients: validIngs.map((i) => ({
            displayName: i.displayName.trim(),
            quantity: Number(i.quantity),
            unitId: i.unitId,
          })),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setCreateOpen(false);
        setTitle("");
        setDescription("");
        setInstructions("");
        setPrepMinutes("30");
        setServings("2");
        setAllergenTagsInput("");
        if (units.length > 0) {
          setIngDrafts([
            { id: crypto.randomUUID(), displayName: "", quantity: "100", unitId: units[0].id },
          ]);
        }
        toast.success(
          currentUser?.role === "admin" ? "Đã tạo và duyệt công thức mới." : "Đã gửi công thức mới",
          currentUser?.role === "admin"
            ? undefined
            : "Đang chờ quản trị viên duyệt trước khi hiển thị chung."
        );
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể tạo công thức.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setCreating(false);
    }
  }

  function openEdit(r: RecipeItem) {
    setDetailTarget(null);
    setEditTarget(r);
    setEditTitle(r.title);
    setEditDesc(r.description);
    setEditInstructions(r.instructions);
    setEditPrep(String(r.prepMinutes));
    setEditServings(String(r.servings));
    setEditAllergensInput((r.allergenTags ?? []).join(", "));
    setEditIngDrafts(
      r.ingredients.length > 0
        ? r.ingredients.map((i) => ({
            id: crypto.randomUUID(),
            displayName: i.displayName,
            quantity: formatQuantity(i.quantity),
            unitId: i.unitId || units[0]?.id || "",
          }))
        : [{ id: crypto.randomUUID(), displayName: "", quantity: "1", unitId: units[0]?.id ?? "" }]
    );
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    const validIngs = editIngDrafts.filter((i) => i.displayName.trim() && Number(i.quantity) > 0);
    if (validIngs.length === 0) {
      toast.error("Vui lòng nhập ít nhất 1 nguyên liệu hợp lệ.");
      return;
    }
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/recipes/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDesc,
          instructions: editInstructions,
          prepMinutes: Number(editPrep),
          servings: Number(editServings),
          allergenTags: parseList(editAllergensInput),
          ingredients: validIngs.map((i) => ({
            displayName: i.displayName.trim(),
            quantity: Number(i.quantity),
            unitId: i.unitId,
          })),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setEditTarget(null);
        toast.success("Đã cập nhật công thức.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật công thức.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/recipes/${deleteTarget.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      if (detailTarget?.id === deleteTarget.id) setDetailTarget(null);
      setDeleteTarget(null);
      toast.success("Đã xóa công thức.");
      await load();
    } else {
      setDeleteTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa công thức.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kho công thức nấu ăn"
        description="Tìm món khớp với nguyên liệu trong tủ lạnh, lưu công thức yêu thích và đóng góp món ngon gia đình."
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Thêm công thức
          </Button>
        }
      />

      {/* Search, Popular & Favorites bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            aria-label="Tìm công thức"
            placeholder="Tìm theo tên món hoặc nguyên liệu..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            variant={popularOnly ? "default" : "outline"}
            onClick={() => setPopularOnly((v) => !v)}
          >
            <Flame className={`size-4 ${popularOnly ? "fill-current" : ""}`} />
            Phổ biến
          </Button>
          <Button
            variant={favoritesOnly ? "warm" : "outline"}
            onClick={() => setFavoritesOnly((v) => !v)}
          >
            <Heart className={`size-4 ${favoritesOnly ? "fill-current" : ""}`} />
            Yêu thích
          </Button>
        </div>
      </div>

      {/* Recipe grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i}>
              <CardHeader className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-2 w-full" />
                <Skeleton className="h-9 w-full rounded-xl" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : recipes.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            q || favoritesOnly || popularOnly
              ? "Không tìm thấy công thức phù hợp"
              : "Kho công thức đang trống"
          }
          description={
            q || favoritesOnly || popularOnly
              ? "Thử xóa bộ lọc tìm kiếm hoặc bỏ chọn Phổ biến / Yêu thích."
              : "Thêm công thức đầu tiên để bắt đầu lập thực đơn cho gia đình."
          }
          action={
            q || favoritesOnly || popularOnly ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQ("");
                  setFavoritesOnly(false);
                  setPopularOnly(false);
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                Thêm công thức
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {recipes.map((r) => {
            const matchPct = Math.round(r.matchRatio * 100);
            return (
              <Card key={r.id} className="flex flex-col transition-shadow hover:shadow-elevated">
                <CardHeader className="space-y-2 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CardTitle className="text-base leading-snug">{r.title}</CardTitle>
                        {r.isPopular && (
                          <Badge variant="warm" className="gap-0.5 text-[10px]">
                            <Flame className="size-2.5" />
                            Phổ biến
                          </Badge>
                        )}
                        {!r.isApproved && (
                          <Badge variant="warning" className="text-[10px]">
                            Chờ duyệt
                          </Badge>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={r.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
                      onClick={() => toggleFavorite(r.id)}
                      className="shrink-0"
                    >
                      <Heart
                        className={`size-4 ${
                          r.isFavorite ? "fill-warm text-warm" : "text-muted-foreground"
                        }`}
                      />
                    </Button>
                  </div>
                  <CardDescription className="line-clamp-2 min-h-[2.6em]">
                    {r.description}
                  </CardDescription>
                  {r.allergenTags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {r.allergenTags.slice(0, 3).map((tag) => (
                        <Badge key={tag} variant="warning" className="px-2 py-0 text-[10px]">
                          Dị ứng: {tag}
                        </Badge>
                      ))}
                      {r.allergenTags.length > 3 && (
                        <Badge variant="muted" className="px-1.5 py-0 text-[10px]">
                          +{r.allergenTags.length - 3}
                        </Badge>
                      )}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="mt-auto space-y-3">
                  {/* Match progress — clean inline row, no nested tinted box */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-foreground">
                        Khớp tủ lạnh: {r.matchedCount}/{r.ingredients.length}
                      </span>
                      <span
                        className={
                          r.matchRatio >= 0.7
                            ? "font-semibold text-success"
                            : "text-muted-foreground"
                        }
                      >
                        {matchPct}%
                      </span>
                    </div>
                    <Progress
                      value={matchPct}
                      size="sm"
                      variant={
                        r.matchRatio >= 0.7 ? "success" : r.matchRatio >= 0.35 ? "warm" : "default"
                      }
                      aria-label={`Độ khớp tủ lạnh của ${r.title}`}
                    />
                  </div>

                  {/* Metadata */}
                  <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" /> {r.prepMinutes}p
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" /> {r.servings} người
                    </span>
                    <span>{r.cookCount} lượt nấu</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setDetailTarget(r)}
                    >
                      <ChefHat className="size-3.5" />
                      Xem chi tiết
                    </Button>
                    {canManage(r) && (
                      <>
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Sửa ${r.title}`}
                          title="Sửa công thức"
                          onClick={() => openEdit(r)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Xóa ${r.title}`}
                          title="Xóa công thức"
                          onClick={() => setDeleteTarget(r)}
                          className="hover:border-destructive/30 hover:bg-destructive-subtle hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Sheet: Xem chi tiết công thức */}
      <Sheet open={detailTarget !== null} onOpenChange={(open) => !open && setDetailTarget(null)}>
        <SheetContent side="right" className="max-w-lg">
          {detailTarget && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <Badge variant={detailTarget.matchRatio >= 0.7 ? "success" : "default"}>
                    Khớp tủ lạnh: {detailTarget.matchedCount}/{detailTarget.ingredients.length}
                  </Badge>
                  {detailTarget.isPopular && (
                    <Badge variant="warm" className="gap-1">
                      <Flame className="size-3" /> Phổ biến
                    </Badge>
                  )}
                  {!detailTarget.isApproved && <Badge variant="warning">Chờ duyệt</Badge>}
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <Clock className="size-3.5" /> {detailTarget.prepMinutes} phút
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <Users className="size-3.5" /> {detailTarget.servings} người
                  </span>
                </div>
                <SheetTitle className="text-xl">{detailTarget.title}</SheetTitle>
                <SheetDescription>{detailTarget.description}</SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={detailTarget.isFavorite ? "warm" : "outline"}
                    onClick={() => toggleFavorite(detailTarget.id)}
                  >
                    <Heart className={`size-4 ${detailTarget.isFavorite ? "fill-current" : ""}`} />
                    {detailTarget.isFavorite ? "Đã yêu thích" : "Yêu thích"}
                  </Button>
                  {currentUser?.role === "admin" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleApproval(detailTarget)}
                    >
                      <CheckCircle2 className="size-4" />
                      {detailTarget.isApproved ? "Bỏ duyệt" : "Duyệt công thức"}
                    </Button>
                  )}
                  {canManage(detailTarget) && (
                    <Button size="sm" variant="outline" onClick={() => openEdit(detailTarget)}>
                      <Pencil className="size-4" />
                      Chỉnh sửa
                    </Button>
                  )}
                </div>

                {detailTarget.allergenTags?.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Cảnh báo dị ứng
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {detailTarget.allergenTags.map((tag) => (
                        <Badge key={tag} variant="warning">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Nguyên liệu ({detailTarget.ingredients.length})
                  </h4>
                  <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-surface-sunken/50">
                    {detailTarget.ingredients.map((i) => (
                      <li
                        key={`${i.displayName}-${i.unitLabel}-${i.quantity}`}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                      >
                        <span className="font-medium text-foreground">{i.displayName}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatQuantity(i.quantity)} {i.unitLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Hướng dẫn chế biến
                  </h4>
                  <div className="rounded-2xl border border-border-subtle bg-card p-4 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                    {detailTarget.instructions}
                  </div>
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Dialog: Thêm công thức mới */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm công thức mới</DialogTitle>
            <DialogDescription>
              {currentUser?.role === "admin"
                ? "Công thức của quản trị viên sẽ được duyệt và hiển thị ngay."
                : "Công thức mới sẽ được quản trị viên xem xét duyệt trước khi hiển thị chung."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="rec-title">Tên món ăn</Label>
                <Input
                  id="rec-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="Vd: Canh chua cá lóc"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-desc">Mô tả ngắn</Label>
                <Input
                  id="rec-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  placeholder="Món canh chua thanh mát cho bữa cơm gia đình..."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-prep">Thời gian nấu (phút)</Label>
                  <Input
                    id="rec-prep"
                    type="number"
                    min={5}
                    max={480}
                    value={prepMinutes}
                    onChange={(e) => setPrepMinutes(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-servings">Khẩu phần</Label>
                  <Input
                    id="rec-servings"
                    type="number"
                    min={1}
                    max={20}
                    value={servings}
                    onChange={(e) => setServings(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Nguyên liệu</Label>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setIngDrafts((prev) => [
                        ...prev,
                        {
                          id: crypto.randomUUID(),
                          displayName: "",
                          quantity: "1",
                          unitId: units[0]?.id ?? "",
                        },
                      ])
                    }
                  >
                    <Plus className="size-3.5" /> Thêm dòng
                  </Button>
                </div>
                {ingDrafts.map((draft, idx) => (
                  <div key={draft.id} className="grid grid-cols-12 items-center gap-1.5">
                    <Input
                      className="col-span-5"
                      placeholder="Tên nguyên liệu"
                      aria-label={`Tên nguyên liệu ${idx + 1}`}
                      value={draft.displayName}
                      required
                      onChange={(e) => {
                        const val = e.target.value;
                        setIngDrafts((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, displayName: val } : d))
                        );
                      }}
                    />
                    <Input
                      className="col-span-3"
                      type="number"
                      step="any"
                      min="0.01"
                      aria-label={`Số lượng nguyên liệu ${idx + 1}`}
                      value={draft.quantity}
                      required
                      onChange={(e) => {
                        const val = e.target.value;
                        setIngDrafts((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, quantity: val } : d))
                        );
                      }}
                    />
                    <Select
                      value={draft.unitId}
                      items={units.map((u) => ({ value: u.id, label: u.label }))}
                      onValueChange={(val) => {
                        if (!val) return;
                        setIngDrafts((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, unitId: val } : d))
                        );
                      }}
                    >
                      <SelectTrigger
                        className="col-span-3"
                        aria-label={`Đơn vị nguyên liệu ${idx + 1}`}
                      >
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
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="col-span-1"
                      disabled={ingDrafts.length <= 1}
                      aria-label="Xóa dòng nguyên liệu"
                      onClick={() => setIngDrafts((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <Label htmlFor="rec-allergens">Nhãn dị ứng (tùy chọn, cách nhau dấu phẩy)</Label>
                <Input
                  id="rec-allergens"
                  value={allergenTagsInput}
                  onChange={(e) => setAllergenTagsInput(e.target.value)}
                  placeholder="tôm, hải sản, đậu phộng..."
                />
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGY_PRESETS.map((preset) => {
                    const active = parseList(allergenTagsInput).some(
                      (t) => t.toLowerCase() === preset.toLowerCase()
                    );
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setAllergenTagsInput((prev) => toggleListToken(prev, preset))
                        }
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize transition-colors",
                          active
                            ? "border-destructive/30 bg-destructive-subtle text-destructive"
                            : "border-border-subtle bg-surface-sunken/70 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rec-instructions">Hướng dẫn chế biến</Label>
                <Textarea
                  id="rec-instructions"
                  rows={4}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  required
                  placeholder="1. Sơ chế nguyên liệu...&#10;2. Nấu chín và nêm gia vị..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? "Đang lưu..." : "Lưu công thức"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Sửa công thức */}
      <Dialog open={editTarget !== null} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa công thức</DialogTitle>
            <DialogDescription>
              Cập nhật thông tin và hướng dẫn chế biến cho món ăn.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-rec-title">Tên món ăn</Label>
                <Input
                  id="edit-rec-title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-rec-desc">Mô tả ngắn</Label>
                <Input
                  id="edit-rec-desc"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-rec-prep">Thời gian nấu (phút)</Label>
                  <Input
                    id="edit-rec-prep"
                    type="number"
                    min={5}
                    max={480}
                    value={editPrep}
                    onChange={(e) => setEditPrep(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-rec-servings">Khẩu phần</Label>
                  <Input
                    id="edit-rec-servings"
                    type="number"
                    min={1}
                    max={20}
                    value={editServings}
                    onChange={(e) => setEditServings(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Nguyên liệu</Label>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setEditIngDrafts((prev) => [
                        ...prev,
                        {
                          id: crypto.randomUUID(),
                          displayName: "",
                          quantity: "1",
                          unitId: units[0]?.id ?? "",
                        },
                      ])
                    }
                  >
                    <Plus className="size-3.5" /> Thêm dòng
                  </Button>
                </div>
                {editIngDrafts.map((draft, idx) => (
                  <div key={draft.id} className="grid grid-cols-12 items-center gap-1.5">
                    <Input
                      className="col-span-5"
                      placeholder="Tên nguyên liệu"
                      aria-label={`Tên nguyên liệu sửa ${idx + 1}`}
                      value={draft.displayName}
                      required
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditIngDrafts((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, displayName: val } : d))
                        );
                      }}
                    />
                    <Input
                      className="col-span-3"
                      type="number"
                      step="any"
                      min="0.01"
                      aria-label={`Số lượng nguyên liệu sửa ${idx + 1}`}
                      value={draft.quantity}
                      required
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditIngDrafts((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, quantity: val } : d))
                        );
                      }}
                    />
                    <Select
                      value={draft.unitId}
                      items={units.map((u) => ({ value: u.id, label: u.label }))}
                      onValueChange={(val) => {
                        if (!val) return;
                        setEditIngDrafts((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, unitId: val } : d))
                        );
                      }}
                    >
                      <SelectTrigger
                        className="col-span-3"
                        aria-label={`Đơn vị nguyên liệu sửa ${idx + 1}`}
                      >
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
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="col-span-1"
                      disabled={editIngDrafts.length <= 1}
                      aria-label="Xóa dòng nguyên liệu"
                      onClick={() => setEditIngDrafts((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-rec-allergens">
                  Nhãn dị ứng (tùy chọn, cách nhau dấu phẩy)
                </Label>
                <Input
                  id="edit-rec-allergens"
                  value={editAllergensInput}
                  onChange={(e) => setEditAllergensInput(e.target.value)}
                  placeholder="tôm, hải sản, đậu phộng..."
                />
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGY_PRESETS.map((preset) => {
                    const active = parseList(editAllergensInput).some(
                      (t) => t.toLowerCase() === preset.toLowerCase()
                    );
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setEditAllergensInput((prev) => toggleListToken(prev, preset))
                        }
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize transition-colors",
                          active
                            ? "border-destructive/30 bg-destructive-subtle text-destructive"
                            : "border-border-subtle bg-surface-sunken/70 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-rec-instructions">Hướng dẫn chế biến</Label>
                <Textarea
                  id="edit-rec-instructions"
                  rows={4}
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: Xác nhận xóa công thức */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa công thức nấu ăn?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa &ldquo;{deleteTarget?.title}&rdquo;? Thao tác này không thể
              hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Xóa công thức</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
