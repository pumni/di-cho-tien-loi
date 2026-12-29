"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Heart,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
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
import { formatQuantity } from "@/lib/utils";

interface RecipeItem {
  id: string;
  title: string;
  description: string;
  instructions: string;
  prepMinutes: number;
  servings: number;
  cookCount: number;
  isApproved: boolean;
  createdBy: string | null;
  isFavorite: boolean;
  matchedCount: number;
  matchRatio: number;
  ingredients: Array<{
    displayName: string;
    quantity: string;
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
  const [msg, setMsg] = useState<{ variant: "success" | "danger"; text: string } | null>(
    null
  );

  // Create Dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [prepMinutes, setPrepMinutes] = useState("30");
  const [servings, setServings] = useState("2");
  const [ingDrafts, setIngDrafts] = useState<IngredientDraft[]>([]);

  // Edit Dialog
  const [editTarget, setEditTarget] = useState<RecipeItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editPrep, setEditPrep] = useState("30");
  const [editServings, setEditServings] = useState("2");

  // Delete Dialog
  const [deleteTarget, setDeleteTarget] = useState<RecipeItem | null>(null);

  const loadMeta = useCallback(async () => {
    const [catRes, meRes] = await Promise.all([
      fetch("/api/catalog"),
      fetch("/api/auth/me"),
    ]);
    if (catRes.ok) {
      const catJson = await catRes.json();
      const loadedUnits: UnitOption[] = catJson.data?.units ?? [];
      setUnits(loadedUnits);
      if (loadedUnits.length > 0 && ingDrafts.length === 0) {
        setIngDrafts([{ displayName: "", quantity: "100", unitId: loadedUnits[0].id }]);
      }
    }
    if (meRes.ok) {
      const meJson = await meRes.json();
      setCurrentUser(meJson.data ?? null);
    }
  }, [ingDrafts.length]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (favoritesOnly) params.set("favoritesOnly", "true");
    const res = await fetch(`/api/recipes?${params.toString()}`);
    if (!res.ok) return;
    const json = await res.json();
    setRecipes(json.data);
  }, [q, favoritesOnly]);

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
    if (res.ok) await load();
  }

  async function toggleApproval(recipe: RecipeItem) {
    setMsg(null);
    const res = await fetch(`/api/recipes/${recipe.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isApproved: !recipe.isApproved }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg({
        variant: "success",
        text: !recipe.isApproved
          ? `Đã duyệt công thức "${recipe.title}".`
          : `Đã chuyển "${recipe.title}" về trạng thái chờ duyệt.`,
      });
      await load();
    } else {
      setMsg({
        variant: "danger",
        text: json?.error?.message ?? "Không thể cập nhật trạng thái duyệt.",
      });
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const validIngs = ingDrafts.filter((i) => i.displayName.trim() && Number(i.quantity) > 0);
    if (validIngs.length === 0) {
      setMsg({ variant: "danger", text: "Vui lòng nhập ít nhất 1 nguyên liệu hợp lệ." });
      return;
    }

    const res = await fetch("/api/recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        instructions,
        prepMinutes: Number(prepMinutes),
        servings: Number(servings),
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
      if (units.length > 0) {
        setIngDrafts([{ displayName: "", quantity: "100", unitId: units[0].id }]);
      }
      setMsg({
        variant: "success",
        text:
          currentUser?.role === "admin"
            ? "Đã tạo và duyệt công thức mới."
            : "Đã gửi công thức mới (đang chờ quản trị viên duyệt).",
      });
      await load();
    } else {
      setMsg({
        variant: "danger",
        text: json?.error?.message ?? "Không thể tạo công thức.",
      });
    }
  }

  function openEdit(r: RecipeItem) {
    setEditTarget(r);
    setEditTitle(r.title);
    setEditDesc(r.description);
    setEditInstructions(r.instructions);
    setEditPrep(String(r.prepMinutes));
    setEditServings(String(r.servings));
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setMsg(null);
    const res = await fetch(`/api/recipes/${editTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editTitle,
        description: editDesc,
        instructions: editInstructions,
        prepMinutes: Number(editPrep),
        servings: Number(editServings),
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setEditTarget(null);
      setMsg({ variant: "success", text: "Đã cập nhật công thức." });
      await load();
    } else {
      setMsg({
        variant: "danger",
        text: json?.error?.message ?? "Không thể cập nhật công thức.",
      });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setMsg(null);
    const res = await fetch(`/api/recipes/${deleteTarget.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      setDeleteTarget(null);
      setMsg({ variant: "success", text: "Đã xóa công thức." });
      await load();
    } else {
      setDeleteTarget(null);
      setMsg({
        variant: "danger",
        text: json?.error?.message ?? "Không thể xóa công thức.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kho công thức nấu ăn"
        description="Tìm món theo nguyên liệu sẵn có trong tủ lạnh, lưu công thức yêu thích và đóng góp món mới."
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Thêm công thức
          </Button>
        }
      />

      {msg && <Alert variant={msg.variant}>{msg.text}</Alert>}

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            className="pl-9"
            placeholder="Tìm theo tên món hoặc nguyên liệu..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Button
          variant={favoritesOnly ? "default" : "outline"}
          onClick={() => setFavoritesOnly((v) => !v)}
        >
          <Heart className={`h-4 w-4 ${favoritesOnly ? "fill-current" : ""}`} />
          Yêu thích
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recipes.map((r) => (
          <Card key={r.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle>{r.title}</CardTitle>
                    {!r.isApproved && <Badge variant="warning">Chờ duyệt</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{r.description}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={r.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
                    onClick={() => toggleFavorite(r.id)}
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        r.isFavorite
                          ? "fill-destructive text-destructive"
                          : "text-muted-foreground"
                      }`}
                    />
                  </Button>
                  {canManage(r) && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Sửa ${r.title}`}
                        onClick={() => openEdit(r)}
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Xóa ${r.title}`}
                        onClick={() => setDeleteTarget(r)}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Badge variant={r.matchRatio >= 0.7 ? "success" : "default"}>
                  Khớp tủ lạnh: {r.matchedCount}/{r.ingredients.length}
                </Badge>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" /> {r.prepMinutes}p
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Users className="h-3.5 w-3.5" /> {r.servings}
                </span>
                <span className="text-xs text-muted-foreground">
                  {r.cookCount} lượt nấu
                </span>
                {currentUser?.role === "admin" && (
                  <Button
                    size="xs"
                    variant="outline"
                    className="ml-auto"
                    onClick={() => toggleApproval(r)}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {r.isApproved ? "Bỏ duyệt" : "Duyệt"}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div>
                <p className="font-semibold mb-1">Nguyên liệu:</p>
                <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                  {r.ingredients.map((i, idx) => (
                    <li key={idx}>
                      {i.displayName}: {formatQuantity(i.quantity)} {i.unitLabel}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold mb-1">Hướng dẫn:</p>
                <p className="text-muted-foreground whitespace-pre-line leading-relaxed">
                  {r.instructions}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Dialog: Thêm công thức mới */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Thêm công thức mới</DialogTitle>
            <DialogDescription>
              {currentUser?.role === "admin"
                ? "Công thức của quản trị viên sẽ được duyệt và hiển thị ngay."
                : "Công thức mới sẽ được quản trị viên xem xét duyệt trước khi hiển thị chung."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Tên món ăn</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Vd: Canh chua cá lóc"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Mô tả ngắn</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                placeholder="Món canh chua thanh mát cho bữa cơm gia đình..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Thời gian nấu (phút)</label>
                <Input
                  type="number"
                  min={5}
                  max={480}
                  value={prepMinutes}
                  onChange={(e) => setPrepMinutes(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Khẩu phần</label>
                <Input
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
                <label className="text-xs font-medium">Nguyên liệu</label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setIngDrafts((prev) => [
                      ...prev,
                      {
                        displayName: "",
                        quantity: "1",
                        unitId: units[0]?.id ?? "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm dòng
                </Button>
              </div>
              {ingDrafts.map((draft, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <Input
                    className="col-span-5"
                    placeholder="Tên nguyên liệu"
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
                    className="col-span-3"
                    value={draft.unitId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngDrafts((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, unitId: val } : d))
                      );
                    }}
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="col-span-1 h-8 w-8"
                    disabled={ingDrafts.length <= 1}
                    aria-label="Xóa dòng nguyên liệu"
                    onClick={() =>
                      setIngDrafts((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Hướng dẫn chế biến</label>
              <Textarea
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                required
                placeholder="1. Sơ chế nguyên liệu...&#10;2. Nấu chín và nêm gia vị..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit">Lưu công thức</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Sửa công thức */}
      <Dialog
        open={editTarget !== null}
        onOpenChange={(open) => !open && setEditTarget(null)}
      >
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Sửa công thức</DialogTitle>
            <DialogDescription>
              Cập nhật thông tin và hướng dẫn chế biến cho món ăn.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Tên món ăn</label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Mô tả ngắn</label>
              <Input
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Thời gian nấu (phút)</label>
                <Input
                  type="number"
                  min={5}
                  max={480}
                  value={editPrep}
                  onChange={(e) => setEditPrep(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Khẩu phần</label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={editServings}
                  onChange={(e) => setEditServings(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Hướng dẫn chế biến</label>
              <Textarea
                rows={4}
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
              >
                Hủy
              </Button>
              <Button type="submit">Lưu thay đổi</Button>
            </div>
          </form>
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
              Bạn chắc chắn muốn xóa &ldquo;{deleteTarget?.title}&rdquo;? Thao tác này
              không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>
              Xóa công thức
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
