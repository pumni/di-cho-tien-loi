"use client";

import { BookOpen, Flame, Heart, Plus, Search } from "lucide-react";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { CookPreviewDialog } from "@/components/meal-plan/meal-dialogs";
import { RecipeCard } from "@/components/recipes/recipe-card";
import {
  DeleteRecipeDialog,
  RecipeBuyMissingDialog,
  RecipeDetailSheet,
  RecipeFormDialog,
  type RecipeMissingItem,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useScheduleRecipeMutation } from "@/hooks/queries/use-meal-plan";
import {
  useCookRecipeMutation,
  useCreateRecipeMutation,
  useDeleteRecipeMutation,
  useRecipeCookPreviewQuery,
  useRecipesQuery,
  useToggleFavoriteRecipeMutation,
  useUpdateRecipeMutation,
} from "@/hooks/queries/use-recipes";
import { useCatalog, useCurrentUser } from "@/hooks/queries/use-shared";
import { useAddMissingToShoppingListMutation } from "@/hooks/queries/use-shopping";
import { getApiErrorMessage } from "@/lib/api-client";
import { formatDateISO, formatQuantity } from "@/lib/utils";

const EMPTY_RECIPES: RecipeItem[] = [];
const EMPTY_UNITS: RecipeUnitOption[] = [];

function RecipesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const catalogQuery = useCatalog();
  const currentUserQuery = useCurrentUser();
  const units = catalogQuery.data?.units ?? EMPTY_UNITS;
  const currentUser = useMemo<RecipeUser | null>(() => {
    const user = currentUserQuery.data;
    return user ? { userId: user.userId, role: user.role } : null;
  }, [currentUserQuery.data]);

  const [q, setQ] = useState(() => searchParams.get("q") ?? "");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [popularOnly, setPopularOnly] = useState(false);

  const recipesQuery = useRecipesQuery({ q, favoritesOnly, popularOnly });
  const recipes = recipesQuery.data ?? EMPTY_RECIPES;
  const loading = recipesQuery.isPending;

  const [detailTarget, setDetailTarget] = useState<RecipeItem | null>(null);

  // Create Dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [prepMinutes, setPrepMinutes] = useState("30");
  const [servings, setServings] = useState("2");
  const [cuisineTagsInput, setCuisineTagsInput] = useState("Việt Nam");
  const [allergenTagsInput, setAllergenTagsInput] = useState("");
  const [ingDrafts, setIngDrafts] = useState<IngredientDraft[]>([]);

  // Edit Dialog state
  const [editTarget, setEditTarget] = useState<RecipeItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editPrep, setEditPrep] = useState("30");
  const [editServings, setEditServings] = useState("2");
  const [editCuisinesInput, setEditCuisinesInput] = useState("Việt Nam");
  const [editAllergensInput, setEditAllergensInput] = useState("");
  const [editIngDrafts, setEditIngDrafts] = useState<IngredientDraft[]>([]);

  const [deleteTarget, setDeleteTarget] = useState<RecipeItem | null>(null);

  // Schedule to meal plan state
  const [scheduleTarget, setScheduleTarget] = useState<RecipeItem | null>(null);
  const [scheduleDate, setScheduleDate] = useState(formatDateISO(new Date()));
  const [scheduleSlot, setScheduleSlot] = useState("dinner");
  const [scheduleServings, setScheduleServings] = useState("2");

  // Buy missing state
  const [buyTarget, setBuyTarget] = useState<{
    recipe: RecipeItem;
    items: RecipeMissingItem[];
  } | null>(null);

  // Cook now state
  const [cookOpen, setCookOpen] = useState(false);
  const [cookRecipe, setCookRecipe] = useState<RecipeItem | null>(null);
  const [cookServings, setCookServings] = useState(2);

  const createRecipeMutation = useCreateRecipeMutation();
  const updateRecipeMutation = useUpdateRecipeMutation();
  const deleteRecipeMutation = useDeleteRecipeMutation();
  const toggleFavoriteMutation = useToggleFavoriteRecipeMutation();
  const cookRecipeMutation = useCookRecipeMutation();
  const scheduleRecipeMutation = useScheduleRecipeMutation();
  const addMissingMutation = useAddMissingToShoppingListMutation();

  const cookPreviewQuery = useRecipeCookPreviewQuery(
    cookRecipe?.id ?? null,
    cookServings,
    cookOpen
  );
  const cookPreview = cookPreviewQuery.data ?? null;
  const loadingCook = cookOpen && (cookPreviewQuery.isPending || cookPreviewQuery.isFetching);

  useEffect(() => {
    const queryParam = searchParams.get("q");
    if (queryParam !== null) setQ(queryParam);
  }, [searchParams]);

  useEffect(() => {
    if (units.length === 0) return;
    setIngDrafts((prev) =>
      prev.length === 0
        ? [
            {
              id: crypto.randomUUID(),
              displayName: "",
              quantity: "100",
              unitId: units[0].id,
            },
          ]
        : prev
    );
  }, [units]);

  useEffect(() => {
    setDetailTarget((prev) => {
      if (!prev) return null;
      return recipes.find((recipe) => recipe.id === prev.id) ?? prev;
    });
  }, [recipes]);

  useEffect(() => {
    if (!cookOpen || !cookPreviewQuery.isError) return;
    toast.error(getApiErrorMessage(cookPreviewQuery.error, "Không thể tải nguyên liệu sẽ trừ."));
    setCookOpen(false);
    setCookRecipe(null);
  }, [cookOpen, cookPreviewQuery.isError, cookPreviewQuery.error]);

  function canManage(recipe: RecipeItem) {
    if (!currentUser) return false;
    return currentUser.role === "admin" || recipe.createdBy === currentUser.userId;
  }

  async function toggleFavorite(id: string) {
    try {
      const result = await toggleFavoriteMutation.mutateAsync(id);
      setDetailTarget((prev) =>
        prev && prev.id === id ? { ...prev, isFavorite: result.isFavorite } : prev
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể cập nhật yêu thích."));
    }
  }

  async function toggleApproval(recipe: RecipeItem) {
    const nextApproved = !recipe.isApproved;
    try {
      await updateRecipeMutation.mutateAsync({ id: recipe.id, isApproved: nextApproved });
      toast.success(
        nextApproved
          ? `Đã duyệt công thức "${recipe.title}".`
          : `Đã chuyển "${recipe.title}" về trạng thái chờ duyệt.`
      );
      setDetailTarget((prev) =>
        prev && prev.id === recipe.id ? { ...prev, isApproved: nextApproved } : prev
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể cập nhật trạng thái duyệt."));
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const validIngs = ingDrafts.filter((i) => i.displayName.trim() && Number(i.quantity) > 0);
    if (validIngs.length === 0) {
      toast.error("Vui lòng nhập ít nhất 1 nguyên liệu hợp lệ.");
      return;
    }
    try {
      await createRecipeMutation.mutateAsync({
        title,
        description,
        instructions,
        prepMinutes: Number(prepMinutes),
        servings: Number(servings),
        cuisineTags: parseRecipeList(cuisineTagsInput).length
          ? parseRecipeList(cuisineTagsInput)
          : ["Việt Nam"],
        allergenTags: parseRecipeList(allergenTagsInput),
        ingredients: validIngs.map((i) => ({
          displayName: i.displayName.trim(),
          quantity: Number(i.quantity),
          unitId: i.unitId,
        })),
      });
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setInstructions("");
      setPrepMinutes("30");
      setServings("2");
      setCuisineTagsInput("Việt Nam");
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
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể tạo công thức."));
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
    setEditCuisinesInput((r.cuisineTags ?? ["Việt Nam"]).join(", "));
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
    try {
      await updateRecipeMutation.mutateAsync({
        id: editTarget.id,
        title: editTitle,
        description: editDesc,
        instructions: editInstructions,
        prepMinutes: Number(editPrep),
        servings: Number(editServings),
        cuisineTags: parseRecipeList(editCuisinesInput).length
          ? parseRecipeList(editCuisinesInput)
          : ["Việt Nam"],
        allergenTags: parseRecipeList(editAllergensInput),
        ingredients: validIngs.map((i) => ({
          displayName: i.displayName.trim(),
          quantity: Number(i.quantity),
          unitId: i.unitId,
        })),
      });
      setEditTarget(null);
      toast.success("Đã cập nhật công thức.");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể cập nhật công thức."));
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const deletedId = deleteTarget.id;
    try {
      await deleteRecipeMutation.mutateAsync(deletedId);
      if (detailTarget?.id === deletedId) setDetailTarget(null);
      toast.success("Đã xóa công thức.");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể xóa công thức."));
    } finally {
      setDeleteTarget(null);
    }
  }

  function openSchedule(recipe: RecipeItem, sv: number) {
    setScheduleTarget(recipe);
    setScheduleDate(formatDateISO(new Date()));
    setScheduleSlot("dinner");
    setScheduleServings(String(sv));
  }

  async function confirmSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!scheduleTarget) return;
    try {
      await scheduleRecipeMutation.mutateAsync({
        mealDate: scheduleDate,
        mealSlot: scheduleSlot,
        recipeId: scheduleTarget.id,
        servings: Math.max(1, Number(scheduleServings) || 2),
      });
      toast.success(
        "Đã thêm vào thực đơn!",
        `"${scheduleTarget.title}" đã lên lịch ngày ${scheduleDate}.`,
        { label: "Xem thực đơn →", onClick: () => router.push("/meal-plan" as Route) }
      );
      setScheduleTarget(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể thêm vào thực đơn."));
    }
  }

  async function confirmBuyMissing(targetListId: string | null) {
    if (!buyTarget) return;
    try {
      const result = await addMissingMutation.mutateAsync({
        targetListId,
        newListTitle: `Nguyên liệu thiếu: ${buyTarget.recipe.title}`,
        periodType: "daily",
        items: buyTarget.items.map((m) => ({
          ingredientId: m.ingredientId,
          itemName: m.displayName,
          quantity: m.missingQty,
          unitId: m.unitId,
          unitCode: m.unitCode,
        })),
      });
      const listId = result.list?.id;
      const mergedCount = Number(result.mergedCount ?? 0);
      const addedCount = Number(result.addedCount ?? result.itemsAdded ?? 0);
      toast.success(
        result.createdNew ? "Đã tạo danh sách mua sắm" : "Đã cập nhật danh sách mua sắm",
        mergedCount > 0
          ? `Thêm mới ${addedCount} món, cộng gộp ${mergedCount} món trùng.`
          : `Đã thêm ${addedCount} nguyên liệu thiếu cho "${buyTarget.recipe.title}".`,
        listId
          ? {
              label: "Mở danh sách →",
              onClick: () => router.push(`/shopping?listId=${listId}` as Route),
            }
          : undefined
      );
      setBuyTarget(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể thêm vào danh sách mua sắm."));
    }
  }

  function openCookNow(recipe: RecipeItem, sv: number) {
    setCookServings(sv);
    setCookRecipe(recipe);
    setCookOpen(true);
  }

  async function confirmCookNow() {
    if (!cookPreview) return;
    try {
      const result = await cookRecipeMutation.mutateAsync({
        recipeId: cookPreview.entryId,
        servings: cookServings,
      });
      toast.success(
        "Đã nấu & cập nhật tồn kho!",
        `Đã tự động trừ ${result.deductedCount} lô nguyên liệu (FIFO, bỏ qua đồ hết hạn).`
      );
      setCookOpen(false);
      setCookRecipe(null);
      router.refresh();
      if (detailTarget?.id === cookPreview.entryId) {
        setDetailTarget((prev) =>
          prev ? { ...prev, cookCount: result.cookCount ?? prev.cookCount + 1 } : prev
        );
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể cập nhật tồn kho."));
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
        onSchedule={openSchedule}
        onBuyMissing={(recipe, items) => setBuyTarget({ recipe, items })}
        onCookNow={openCookNow}
      />

      <RecipeBuyMissingDialog
        open={buyTarget !== null}
        onOpenChange={(open) => !open && setBuyTarget(null)}
        recipeTitle={buyTarget?.recipe.title ?? ""}
        items={buyTarget?.items ?? []}
        submitting={addMissingMutation.isPending}
        onConfirm={confirmBuyMissing}
      />

      <CookPreviewDialog
        open={cookOpen}
        onOpenChange={(open) => {
          setCookOpen(open);
          if (!open) setCookRecipe(null);
        }}
        loading={loadingCook}
        preview={cookPreview}
        cooking={cookRecipeMutation.isPending}
        onConfirm={confirmCookNow}
      />

      <Dialog
        open={scheduleTarget !== null}
        onOpenChange={(open) => !open && setScheduleTarget(null)}
      >
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Thêm món vào thực đơn</DialogTitle>
            <DialogDescription>
              {scheduleTarget ? `Lên lịch "${scheduleTarget.title}" cho bữa ăn gia đình.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={confirmSchedule} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-plan-date">Ngày</Label>
                  <Input
                    id="rec-plan-date"
                    type="date"
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-plan-slot">Buổi ăn</Label>
                  <Select
                    value={scheduleSlot}
                    items={{
                      breakfast: "Bữa sáng",
                      lunch: "Bữa trưa",
                      dinner: "Bữa tối",
                      snack: "Bữa phụ",
                    }}
                    onValueChange={(val) => {
                      if (val) setScheduleSlot(val);
                    }}
                  >
                    <SelectTrigger id="rec-plan-slot">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="breakfast">Bữa sáng</SelectItem>
                      <SelectItem value="lunch">Bữa trưa</SelectItem>
                      <SelectItem value="dinner">Bữa tối</SelectItem>
                      <SelectItem value="snack">Bữa phụ</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-plan-servings">Khẩu phần</Label>
                <Input
                  id="rec-plan-servings"
                  type="number"
                  min={1}
                  max={20}
                  value={scheduleServings}
                  onChange={(e) => setScheduleServings(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setScheduleTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={scheduleRecipeMutation.isPending}>
                  {scheduleRecipeMutation.isPending ? "Đang lưu..." : "Xác nhận thêm"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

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
        submitting={createRecipeMutation.isPending}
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
        cuisineInput={cuisineTagsInput}
        setCuisineInput={setCuisineTagsInput}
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
        submitting={updateRecipeMutation.isPending}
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
        cuisineInput={editCuisinesInput}
        setCuisineInput={setEditCuisinesInput}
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

export default function RecipesPage() {
  return (
    <Suspense fallback={null}>
      <RecipesPageContent />
    </Suspense>
  );
}
