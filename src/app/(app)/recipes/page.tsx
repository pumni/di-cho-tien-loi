"use client";

import { BookOpen, Flame, Heart, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { RecipeCard } from "@/components/recipes/recipe-card";
import {
  DeleteRecipeDialog,
  RecipeDetailSheet,
  RecipeFormDialog,
} from "@/components/recipes/recipe-dialogs";
import {
  type IngredientDraft,
  parseRecipeList,
  type RecipeItem,
  type RecipeUnitOption,
  type RecipeUser,
} from "@/components/recipes/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { formatQuantity } from "@/lib/utils";

export default function RecipesPage() {
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [units, setUnits] = useState<RecipeUnitOption[]>([]);
  const [currentUser, setCurrentUser] = useState<RecipeUser | null>(null);
  const [q, setQ] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [popularOnly, setPopularOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const [detailTarget, setDetailTarget] = useState<RecipeItem | null>(null);

  // Create Dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [prepMinutes, setPrepMinutes] = useState("30");
  const [servings, setServings] = useState("2");
  const [allergenTagsInput, setAllergenTagsInput] = useState("");
  const [ingDrafts, setIngDrafts] = useState<IngredientDraft[]>([]);

  // Edit Dialog state
  const [editTarget, setEditTarget] = useState<RecipeItem | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editPrep, setEditPrep] = useState("30");
  const [editServings, setEditServings] = useState("2");
  const [editAllergensInput, setEditAllergensInput] = useState("");
  const [editIngDrafts, setEditIngDrafts] = useState<IngredientDraft[]>([]);

  const [deleteTarget, setDeleteTarget] = useState<RecipeItem | null>(null);

  const loadMeta = useCallback(async () => {
    const [catRes, meRes] = await Promise.all([fetch("/api/catalog"), fetch("/api/auth/me")]);
    if (catRes.ok) {
      const catJson = await catRes.json();
      const loadedUnits: RecipeUnitOption[] = catJson.data?.units ?? [];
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
    const params = new URLSearchParams(window.location.search);
    const queryParam = params.get("q");
    if (queryParam) setQ(queryParam);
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
          allergenTags: parseRecipeList(allergenTagsInput),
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
          allergenTags: parseRecipeList(editAllergensInput),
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
          {recipes.map((r) => (
            <RecipeCard
              key={r.id}
              recipe={r}
              canManage={canManage(r)}
              onToggleFavorite={toggleFavorite}
              onViewDetail={setDetailTarget}
              onEdit={openEdit}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      <RecipeDetailSheet
        recipe={detailTarget}
        currentUser={currentUser}
        canManage={detailTarget ? canManage(detailTarget) : false}
        onClose={() => setDetailTarget(null)}
        onToggleFavorite={toggleFavorite}
        onToggleApproval={toggleApproval}
        onEdit={openEdit}
      />

      <RecipeFormDialog
        idPrefix="rec"
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Thêm công thức mới"
        description={
          currentUser?.role === "admin"
            ? "Công thức của quản trị viên sẽ được duyệt và hiển thị ngay."
            : "Công thức mới sẽ được quản trị viên xem xét duyệt trước khi hiển thị chung."
        }
        submitLabel="Lưu công thức"
        submittingLabel="Đang lưu..."
        submitting={creating}
        onSubmit={handleCreate}
        name={title}
        setName={setTitle}
        desc={description}
        setDesc={setDescription}
        instructions={instructions}
        setInstructions={setInstructions}
        prepMinutes={prepMinutes}
        setPrepMinutes={setPrepMinutes}
        servings={servings}
        setServings={setServings}
        allergenInput={allergenTagsInput}
        setAllergenInput={setAllergenTagsInput}
        ingDrafts={ingDrafts}
        setIngDrafts={setIngDrafts}
        units={units}
      />

      <RecipeFormDialog
        idPrefix="edit-rec"
        open={editTarget !== null}
        onOpenChange={(open) => !open && setEditTarget(null)}
        title="Sửa công thức"
        description="Cập nhật thông tin và hướng dẫn chế biến cho món ăn."
        submitLabel="Lưu thay đổi"
        submittingLabel="Đang lưu..."
        submitting={savingEdit}
        onSubmit={handleSaveEdit}
        name={editTitle}
        setName={setEditTitle}
        desc={editDesc}
        setDesc={setEditDesc}
        instructions={editInstructions}
        setInstructions={setEditInstructions}
        prepMinutes={editPrep}
        setPrepMinutes={setEditPrep}
        servings={editServings}
        setServings={setEditServings}
        allergenInput={editAllergensInput}
        setAllergenInput={setEditAllergensInput}
        ingDrafts={editIngDrafts}
        setIngDrafts={setEditIngDrafts}
        units={units}
      />

      <DeleteRecipeDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
