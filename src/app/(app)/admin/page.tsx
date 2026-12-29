"use client";

import {
  AlertTriangle,
  BookOpen,
  Carrot,
  CheckCircle2,
  ChefHat,
  Clock,
  Eye,
  FolderOpen,
  Pencil,
  Plus,
  Refrigerator,
  Ruler,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KpiValue, PageHeader } from "@/components/ui/page-header";
import { ScrollArea } from "@/components/ui/scroll-area";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { cn, formatQuantity } from "@/lib/utils";

interface Metrics {
  totalUsers: number;
  totalFridgeItems: number;
  totalRecipes: number;
  aiCalls: { gemini: number; fallback: number; cache: number };
  aiPerformance?: {
    totalCalls: number;
    avgLatencyMs: number;
    errorCount: number;
    successRate: number;
    recentErrors: Array<{
      id: string;
      source: string;
      latencyMs: number;
      errorCode: string | null;
      createdAt: string;
    }>;
  };
}
interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: "owner" | "member" | "admin";
  isActive: boolean;
}
interface Category {
  id: string;
  name: string;
  storageTip: string;
  defaultShelfLifeDays: number;
}
interface UnitItem {
  id: string;
  code: string;
  label: string;
  dimension: "mass" | "volume" | "count";
}
interface UnitConversionItem {
  fromUnitId: string;
  toUnitId: string;
  fromCode: string;
  toCode: string;
  factor: number;
}
interface AdminRecipeIngredient {
  displayName: string;
  quantity: string;
  unitLabel: string;
}
interface AdminRecipe {
  id: string;
  title: string;
  description: string;
  instructions: string;
  prepMinutes: number;
  servings: number;
  cookCount: number;
  cuisineTags?: string[];
  allergenTags?: string[];
  isApproved: boolean;
  isSystem: boolean;
  createdBy?: string | null;
  creatorName?: string | null;
  creatorEmail?: string | null;
  createdAt?: string;
  ingredients?: AdminRecipeIngredient[];
}
interface AdminIngredient {
  id: string;
  name: string;
  normalizedName: string;
  categoryId: string;
  categoryName: string;
  defaultUnitId: string;
  defaultUnitLabel: string;
  aliases: string[];
  isVerified: boolean;
}

const dimensionLabel: Record<string, string> = {
  mass: "Khối lượng",
  volume: "Thể tích",
  count: "Đếm",
};

export default function AdminPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [conversions, setConversions] = useState<UnitConversionItem[]>([]);
  const [recipes, setRecipes] = useState<AdminRecipe[]>([]);
  const [ingredientsList, setIngredientsList] = useState<AdminIngredient[]>([]);
  const [activeTab, setActiveTab] = useState("users");
  const [ingSearch, setIngSearch] = useState("");
  const [ingStatusFilter, setIngStatusFilter] = useState<"all" | "pending" | "verified">("all");
  const [recipeSearch, setRecipeSearch] = useState("");
  const [recipeStatusFilter, setRecipeStatusFilter] = useState<"all" | "pending" | "approved">(
    "all"
  );
  const [reviewIngredient, setReviewIngredient] = useState<AdminIngredient | null>(null);
  const [reviewRecipe, setReviewRecipe] = useState<AdminRecipe | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User Create / Delete
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<"owner" | "member" | "admin">("owner");
  const [creatingUser, setCreatingUser] = useState(false);
  const [editUserTarget, setEditUserTarget] = useState<AdminUser | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUserPassword, setEditUserPassword] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<AdminUser | null>(null);

  // Category Create / Edit / Delete
  const [catName, setCatName] = useState("");
  const [catTip, setCatTip] = useState("");
  const [catDays, setCatDays] = useState("7");
  const [creatingCat, setCreatingCat] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");
  const [editTip, setEditTip] = useState("");
  const [editDays, setEditDays] = useState("7");
  const [savingCat, setSavingCat] = useState(false);
  const [deleteCat, setDeleteCat] = useState<Category | null>(null);

  // Unit Create / Edit / Delete
  const [unitCode, setUnitCode] = useState("");
  const [unitLabel, setUnitLabel] = useState("");
  const [unitDimension, setUnitDimension] = useState<"mass" | "volume" | "count">("count");
  const [creatingUnit, setCreatingUnit] = useState(false);
  const [editUnitTarget, setEditUnitTarget] = useState<UnitItem | null>(null);
  const [editUnitLabel, setEditUnitLabel] = useState("");
  const [editUnitDimension, setEditUnitDimension] = useState<"mass" | "volume" | "count">("count");
  const [savingUnit, setSavingUnit] = useState(false);
  const [deleteUnitTarget, setDeleteUnitTarget] = useState<UnitItem | null>(null);

  // Unit conversion create
  const [convFromId, setConvFromId] = useState("");
  const [convToId, setConvToId] = useState("");
  const [convFactor, setConvFactor] = useState("1000");
  const [savingConv, setSavingConv] = useState(false);

  // Recipe Delete
  const [deleteRecipeTarget, setDeleteRecipeTarget] = useState<AdminRecipe | null>(null);

  // Ingredients Create / Edit / Delete
  const [ingName, setIngName] = useState("");
  const [ingCatId, setIngCatId] = useState("");
  const [ingUnitId, setIngUnitId] = useState("");
  const [ingAliases, setIngAliases] = useState("");
  const [creatingIng, setCreatingIng] = useState(false);
  const [editIngTarget, setEditIngTarget] = useState<AdminIngredient | null>(null);
  const [editIngName, setEditIngName] = useState("");
  const [editIngCatId, setEditIngCatId] = useState("");
  const [editIngUnitId, setEditIngUnitId] = useState("");
  const [editIngAliases, setEditIngAliases] = useState("");
  const [savingIng, setSavingIng] = useState(false);
  const [deleteIngTarget, setDeleteIngTarget] = useState<AdminIngredient | null>(null);

  const load = useCallback(async () => {
    try {
      const [mRes, uRes, cRes, unitRes, rRes, ingRes, meRes] = await Promise.all([
        fetch("/api/admin/metrics"),
        fetch("/api/admin/users"),
        fetch("/api/admin/categories"),
        fetch("/api/admin/units"),
        fetch("/api/recipes"),
        fetch("/api/admin/ingredients"),
        fetch("/api/auth/me"),
      ]);
      if (mRes.status === 403 || uRes.status === 403) {
        setError("Bạn không có quyền truy cập trang quản trị (cần vai trò quản trị viên).");
        return;
      }
      const [mJson, uJson, cJson, unitJson, rJson, ingJson, meJson] = await Promise.all([
        mRes.json(),
        uRes.json(),
        cRes.json(),
        unitRes.json(),
        rRes.json(),
        ingRes.json(),
        meRes.json(),
      ]);
      const loadedCats: Category[] = cJson.data ?? [];
      const loadedUnits: UnitItem[] = unitJson.data?.units ?? [];
      setMetrics(mJson.data);
      setUsers(uJson.data ?? []);
      setCategories(loadedCats);
      setUnits(loadedUnits);
      setConversions(unitJson.data?.conversions ?? []);
      setRecipes(rJson.data ?? []);
      setIngredientsList(ingJson.data ?? []);
      setCurrentUserId(meJson.data?.userId ?? null);
      if (loadedCats.length > 0 && !ingCatId) setIngCatId(loadedCats[0].id);
      if (loadedUnits.length > 0 && !ingUnitId) setIngUnitId(loadedUnits[0].id);
    } catch {
      setError("Không thể tải dữ liệu quản trị.");
    } finally {
      setLoading(false);
    }
  }, [ingCatId, ingUnitId]);

  useEffect(() => {
    load();
  }, [load]);

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Đã tạo tài khoản người dùng mới.");
        setCreateUserOpen(false);
        setNewUserName("");
        setNewUserEmail("");
        setNewUserPassword("");
        setNewUserRole("owner");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể tạo tài khoản.");
      }
    } finally {
      setCreatingUser(false);
    }
  }

  function openEditUser(user: AdminUser) {
    setEditUserTarget(user);
    setEditUserName(user.fullName);
    setEditUserPassword("");
  }

  async function saveEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editUserTarget) return;
    setSavingUser(true);
    try {
      const payload: Record<string, unknown> = {
        id: editUserTarget.id,
        fullName: editUserName.trim(),
      };
      if (editUserPassword.trim()) {
        payload.newPassword = editUserPassword;
      }
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(
          editUserPassword.trim()
            ? "Đã cập nhật tên & đặt lại mật khẩu."
            : "Đã cập nhật thông tin tài khoản."
        );
        setEditUserTarget(null);
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật tài khoản.");
      }
    } finally {
      setSavingUser(false);
    }
  }

  async function updateUser(
    id: string,
    payload: { role?: "owner" | "member" | "admin"; isActive?: boolean }
  ) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...payload }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success("Đã cập nhật tài khoản người dùng.");
      await load();
    } else {
      toast.error(json?.error?.message ?? "Không thể cập nhật tài khoản.");
    }
  }

  async function confirmDeleteUser() {
    if (!deleteUserTarget) return;
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(deleteUserTarget.id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(`Đã xóa tài khoản ${deleteUserTarget.email}.`);
      setDeleteUserTarget(null);
      await load();
    } else {
      setDeleteUserTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa tài khoản.");
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setCreatingCat(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName,
          storageTip: catTip,
          defaultShelfLifeDays: Number(catDays),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setCatName("");
        setCatTip("");
        setCatDays("7");
        toast.success("Đã thêm danh mục thực phẩm mới.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm danh mục.");
      }
    } finally {
      setCreatingCat(false);
    }
  }

  function openEditCategory(cat: Category) {
    setEditCat(cat);
    setEditName(cat.name);
    setEditTip(cat.storageTip);
    setEditDays(String(cat.defaultShelfLifeDays));
  }

  async function saveEditCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!editCat) return;
    setSavingCat(true);
    try {
      const res = await fetch(`/api/admin/categories/${editCat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          storageTip: editTip,
          defaultShelfLifeDays: Number(editDays),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setEditCat(null);
        toast.success("Đã cập nhật danh mục thực phẩm.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật danh mục.");
      }
    } finally {
      setSavingCat(false);
    }
  }

  async function confirmDeleteCategory() {
    if (!deleteCat) return;
    const res = await fetch(`/api/admin/categories/${deleteCat.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      setDeleteCat(null);
      toast.success("Đã xóa danh mục thực phẩm.");
      await load();
    } else {
      setDeleteCat(null);
      toast.error(
        json?.error?.message ?? "Không thể xóa danh mục (có thể đang được thực phẩm tham chiếu)."
      );
    }
  }

  async function createUnit(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUnit(true);
    try {
      const res = await fetch("/api/admin/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: unitCode,
          label: unitLabel,
          dimension: unitDimension,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setUnitCode("");
        setUnitLabel("");
        setUnitDimension("count");
        toast.success("Đã thêm đơn vị tính mới.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm đơn vị tính.");
      }
    } finally {
      setCreatingUnit(false);
    }
  }

  function openEditUnit(unit: UnitItem) {
    setEditUnitTarget(unit);
    setEditUnitLabel(unit.label);
    setEditUnitDimension(unit.dimension);
  }

  async function saveEditUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!editUnitTarget) return;
    setSavingUnit(true);
    try {
      const res = await fetch(`/api/admin/units/${editUnitTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: editUnitLabel.trim(),
          dimension: editUnitDimension,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setEditUnitTarget(null);
        toast.success("Đã cập nhật đơn vị tính.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật đơn vị tính.");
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
        await load();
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
    const json = await res.json();
    if (res.ok) {
      toast.success("Đã xóa quy tắc quy đổi.");
      await load();
    } else {
      toast.error(json?.error?.message ?? "Không thể xóa quy tắc quy đổi.");
    }
  }

  async function confirmDeleteUnit() {
    if (!deleteUnitTarget) return;
    const res = await fetch(`/api/admin/units/${deleteUnitTarget.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      setDeleteUnitTarget(null);
      toast.success(`Đã xóa đơn vị "${deleteUnitTarget.label}".`);
      await load();
    } else {
      setDeleteUnitTarget(null);
      toast.error(
        json?.error?.message ?? "Không thể xóa đơn vị (đang được thực phẩm hoặc công thức dùng)."
      );
    }
  }

  async function toggleRecipeApproval(recipe: AdminRecipe) {
    const res = await fetch(`/api/recipes/${recipe.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isApproved: !recipe.isApproved }),
    });
    const json = await res.json();
    if (res.ok) {
      const nextApproved = !recipe.isApproved;
      toast.success(
        nextApproved
          ? `Đã duyệt công thức "${recipe.title}".`
          : `Đã gỡ duyệt công thức "${recipe.title}".`
      );
      if (reviewRecipe?.id === recipe.id) {
        setReviewRecipe({ ...reviewRecipe, isApproved: nextApproved });
      }
      await load();
    } else {
      toast.error(json?.error?.message ?? "Không thể cập nhật trạng thái duyệt.");
    }
  }

  async function confirmDeleteRecipe() {
    if (!deleteRecipeTarget) return;
    const res = await fetch(`/api/recipes/${deleteRecipeTarget.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      if (reviewRecipe?.id === deleteRecipeTarget.id) setReviewRecipe(null);
      setDeleteRecipeTarget(null);
      toast.success(`Đã xóa công thức "${deleteRecipeTarget.title}".`);
      await load();
    } else {
      setDeleteRecipeTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa công thức.");
    }
  }

  async function createIngredient(e: React.FormEvent) {
    e.preventDefault();
    if (!ingName.trim() || !ingCatId || !ingUnitId) return;
    setCreatingIng(true);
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
            .map((a) => a.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setIngName("");
        setIngAliases("");
        toast.success("Đã thêm nguyên liệu chuẩn mới.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể thêm nguyên liệu.");
      }
    } finally {
      setCreatingIng(false);
    }
  }

  function openEditIngredient(ing: AdminIngredient) {
    setEditIngTarget(ing);
    setEditIngName(ing.name);
    setEditIngCatId(ing.categoryId);
    setEditIngUnitId(ing.defaultUnitId);
    setEditIngAliases((ing.aliases ?? []).join(", "));
  }

  async function saveEditIngredient(e: React.FormEvent) {
    e.preventDefault();
    if (!editIngTarget) return;
    setSavingIng(true);
    try {
      const res = await fetch(`/api/admin/ingredients/${editIngTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editIngName.trim(),
          categoryId: editIngCatId,
          defaultUnitId: editIngUnitId,
          aliases: editIngAliases
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        if (reviewIngredient?.id === editIngTarget.id) {
          const catObj = categories.find((c) => c.id === editIngCatId);
          const unitObj = units.find((u) => u.id === editIngUnitId);
          setReviewIngredient({
            ...reviewIngredient,
            name: editIngName.trim(),
            normalizedName: json.data?.normalizedName ?? reviewIngredient.normalizedName,
            categoryId: editIngCatId,
            categoryName: catObj?.name ?? reviewIngredient.categoryName,
            defaultUnitId: editIngUnitId,
            defaultUnitLabel: unitObj?.label ?? reviewIngredient.defaultUnitLabel,
            aliases: editIngAliases
              .split(",")
              .map((a) => a.trim())
              .filter(Boolean),
          });
        }
        setEditIngTarget(null);
        toast.success("Đã cập nhật nguyên liệu chuẩn.");
        await load();
      } else {
        toast.error(json?.error?.message ?? "Không thể cập nhật nguyên liệu.");
      }
    } finally {
      setSavingIng(false);
    }
  }

  async function toggleIngredientVerified(ing: AdminIngredient) {
    const res = await fetch(`/api/admin/ingredients/${ing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isVerified: !ing.isVerified }),
    });
    if (res.ok) {
      const nextVerified = !ing.isVerified;
      toast.success(nextVerified ? `Đã xác minh "${ing.name}".` : `Đã gỡ xác minh "${ing.name}".`);
      if (reviewIngredient?.id === ing.id) {
        setReviewIngredient({ ...reviewIngredient, isVerified: nextVerified });
      }
      await load();
    } else {
      toast.error("Không thể cập nhật trạng thái xác minh.");
    }
  }

  async function confirmDeleteIngredient() {
    if (!deleteIngTarget) return;
    const res = await fetch(`/api/admin/ingredients/${deleteIngTarget.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      if (reviewIngredient?.id === deleteIngTarget.id) setReviewIngredient(null);
      setDeleteIngTarget(null);
      toast.success(`Đã xóa nguyên liệu "${deleteIngTarget.name}".`);
      await load();
    } else {
      setDeleteIngTarget(null);
      toast.error(json?.error?.message ?? "Không thể xóa nguyên liệu.");
    }
  }

  const pendingRecipesCount = useMemo(() => recipes.filter((r) => !r.isApproved).length, [recipes]);
  const pendingIngredientsCount = useMemo(
    () => ingredientsList.filter((i) => !i.isVerified).length,
    [ingredientsList]
  );

  // Pending/unverified items always sorted to the top for fast moderation
  const visibleIngredients = useMemo(() => {
    const kw = ingSearch.trim().toLowerCase();
    return [...ingredientsList]
      .filter((ing) => {
        if (ingStatusFilter === "pending" && ing.isVerified) return false;
        if (ingStatusFilter === "verified" && !ing.isVerified) return false;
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
  }, [ingredientsList, ingSearch, ingStatusFilter]);

  const visibleRecipes = useMemo(() => {
    const kw = recipeSearch.trim().toLowerCase();
    return [...recipes]
      .filter((r) => {
        if (recipeStatusFilter === "pending" && r.isApproved) return false;
        if (recipeStatusFilter === "approved" && !r.isApproved) return false;
        if (!kw) return true;
        return (
          r.title.toLowerCase().includes(kw) ||
          r.description.toLowerCase().includes(kw) ||
          (r.creatorName ?? "").toLowerCase().includes(kw) ||
          (r.ingredients ?? []).some((i) => i.displayName.toLowerCase().includes(kw))
        );
      })
      .sort((a, b) => {
        if (a.isApproved !== b.isApproved) return a.isApproved ? 1 : -1;
        return a.title.localeCompare(b.title, "vi");
      });
  }, [recipes, recipeSearch, recipeStatusFilter]);

  if (error) {
    return <Alert variant="danger">{error}</Alert>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản trị hệ thống"
        description="Quản lý tài khoản, danh mục thực phẩm, đơn vị tính, kiểm duyệt công thức và giám sát thống kê AI."
      />

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-start justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Tổng người dùng
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-xl bg-secondary text-primary">
              <Users className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue>{metrics?.totalUsers ?? 0}</KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Lô thực phẩm
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-xl bg-warm-subtle text-warm">
              <Refrigerator className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue>{metrics?.totalFridgeItems ?? 0}</KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Công thức ({pendingRecipesCount} chờ duyệt)
            </CardTitle>
            <span className="flex size-8 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <BookOpen className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue>{metrics?.totalRecipes ?? 0}</KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Lượt gọi AI (G / C / FB)
            </CardTitle>
            <Sparkles className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              <p className="font-heading text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {metrics?.aiCalls.gemini ?? 0} / {metrics?.aiCalls.cache ?? 0} /{" "}
                {metrics?.aiCalls.fallback ?? 0}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {metrics?.aiPerformance && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Hiệu suất & Nhật ký lỗi AI</CardTitle>
            <CardDescription>
              Theo dõi độ trễ trung bình, tỷ lệ thành công và các lỗi gần nhất (không chứa PII).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs tabular-nums">
              <span className="text-muted-foreground">
                Tổng lượt:{" "}
                <strong className="text-foreground">{metrics.aiPerformance.totalCalls}</strong>
              </span>
              <span className="text-muted-foreground">
                Độ trễ TB:{" "}
                <strong className="text-foreground">{metrics.aiPerformance.avgLatencyMs} ms</strong>
              </span>
              <span className="text-muted-foreground">
                Tỷ lệ thành công:{" "}
                <strong className="text-success">{metrics.aiPerformance.successRate}%</strong>
              </span>
              <span className="text-muted-foreground">
                Lỗi / Fallback:{" "}
                <strong
                  className={
                    metrics.aiPerformance.errorCount > 0 ? "text-warning" : "text-foreground"
                  }
                >
                  {metrics.aiPerformance.errorCount}
                </strong>
              </span>
            </div>
            {metrics.aiPerformance.recentErrors.length > 0 && (
              <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-sunken/40 text-xs">
                {metrics.aiPerformance.recentErrors.map((errLog) => (
                  <li
                    key={errLog.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="warning">{errLog.source}</Badge>
                      <span className="font-mono text-foreground">
                        {errLog.errorCode ?? "UNKNOWN_ERROR"}
                      </span>
                    </div>
                    <span className="text-muted-foreground tabular-nums">
                      {errLog.latencyMs} ms · {new Date(errLog.createdAt).toLocaleString("vi-VN")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {(pendingRecipesCount > 0 || pendingIngredientsCount > 0) && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-warning/30 bg-warning-subtle/60 px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
            <div className="text-sm">
              <p className="font-semibold text-foreground">Hàng đợi cần kiểm duyệt</p>
              <p className="text-xs text-muted-foreground">
                {[
                  pendingRecipesCount > 0 ? `${pendingRecipesCount} công thức chờ duyệt` : null,
                  pendingIngredientsCount > 0
                    ? `${pendingIngredientsCount} nguyên liệu chờ xác minh`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                . Bấm nút bên cạnh để mở nhanh và xem chi tiết trước khi xác nhận.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {pendingIngredientsCount > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setActiveTab("ingredients");
                  setIngStatusFilter("pending");
                }}
              >
                <Carrot className="size-3.5" />
                Xem {pendingIngredientsCount} nguyên liệu
              </Button>
            )}
            {pendingRecipesCount > 0 && (
              <Button
                size="sm"
                variant="default"
                onClick={() => {
                  setActiveTab("recipes");
                  setRecipeStatusFilter("pending");
                }}
              >
                <BookOpen className="size-3.5" />
                Duyệt {pendingRecipesCount} công thức
              </Button>
            )}
          </div>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <ScrollArea orientation="horizontal" className="-mx-1 -mb-2">
          <div className="w-max min-w-full px-1 pb-2">
            <TabsList>
              <TabsTrigger value="users">
                <Users className="size-4" />
                Tài khoản
              </TabsTrigger>
              <TabsTrigger value="categories">
                <FolderOpen className="size-4" />
                Danh mục
              </TabsTrigger>
              <TabsTrigger value="units">
                <Ruler className="size-4" />
                Đơn vị tính
              </TabsTrigger>
              <TabsTrigger value="ingredients">
                <Carrot className="size-4" />
                Nguyên liệu
                {pendingIngredientsCount > 0 && (
                  <Badge variant="warning" className="ml-1 px-1.5 py-0 text-[10px] tabular-nums">
                    {pendingIngredientsCount}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="recipes">
                <BookOpen className="size-4" />
                Công thức
                {pendingRecipesCount > 0 && (
                  <Badge variant="warning" className="ml-1 px-1.5 py-0 text-[10px] tabular-nums">
                    {pendingRecipesCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>
        </ScrollArea>

        {/* Tab: Users */}
        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Quản lý tài khoản</CardTitle>
                <CardDescription>
                  Tạo mới, phân quyền vai trò, tạm khóa / mở khóa hoặc xóa tài khoản người dùng.
                </CardDescription>
              </div>
              <Button size="sm" onClick={() => setCreateUserOpen(true)}>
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
                      <tr className="border-b border-border-subtle text-left text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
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
                              items={{
                                owner: "Chủ hộ",
                                member: "Thành viên",
                                admin: "Quản trị viên",
                              }}
                              onValueChange={(val) => {
                                if (!val) return;
                                updateUser(u.id, {
                                  role: val as "owner" | "member" | "admin",
                                });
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
                                  onClick={() => setDeleteUserTarget(u)}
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
        </TabsContent>

        {/* Tab: Categories */}
        <TabsContent value="categories" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Quản lý danh mục thực phẩm chuẩn</CardTitle>
              <CardDescription>
                Cấu hình mẹo bảo quản và số ngày hạn dùng gợi ý cho từng nhóm hàng.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={createCategory}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
              >
                <Input
                  className="sm:col-span-3"
                  aria-label="Tên danh mục mới"
                  placeholder="Tên danh mục..."
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                />
                <Input
                  className="sm:col-span-5"
                  aria-label="Gợi ý bảo quản tối ưu"
                  placeholder="Gợi ý bảo quản tối ưu..."
                  required
                  value={catTip}
                  onChange={(e) => setCatTip(e.target.value)}
                />
                <Input
                  className="sm:col-span-2"
                  aria-label="Hạn dùng mặc định (ngày)"
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={catDays}
                  onChange={(e) => setCatDays(e.target.value)}
                  title="Hạn dùng mặc định (ngày)"
                />
                <Button type="submit" className="sm:col-span-2" disabled={creatingCat}>
                  <Plus className="size-4" />
                  Thêm
                </Button>
              </form>

              {loading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-xl" />
                  ))}
                </div>
              ) : categories.length === 0 ? (
                <EmptyState
                  compact
                  icon={FolderOpen}
                  title="Chưa có danh mục nào"
                  description="Thêm danh mục đầu tiên để phân loại thực phẩm."
                />
              ) : (
                <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle">
                  {categories.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-col gap-2 bg-card px-4 py-3 transition-colors hover:bg-surface-sunken/35 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{c.name}</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {c.storageTip}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant="muted" className="tabular-nums">
                          Mặc định {c.defaultShelfLifeDays} ngày
                        </Badge>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Sửa danh mục ${c.name}`}
                          onClick={() => openEditCategory(c)}
                        >
                          <Pencil className="size-4 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Xóa danh mục ${c.name}`}
                          onClick={() => setDeleteCat(c)}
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
        </TabsContent>

        {/* Tab: Units */}
        <TabsContent value="units" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Quản lý đơn vị tính & quy đổi</CardTitle>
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
                  items={{
                    mass: "Khối lượng",
                    volume: "Thể tích",
                    count: "Đếm",
                  }}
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

              <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle">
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
                      <Badge variant="muted">{dimensionLabel[u.dimension] ?? u.dimension}</Badge>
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
                        onClick={() => setDeleteUnitTarget(u)}
                        className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="space-y-3 border-t border-border-subtle pt-4">
                <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Quy tắc quy đổi đơn vị
                </h4>
                <form
                  onSubmit={saveConversion}
                  className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3 sm:grid-cols-12"
                >
                  <Select
                    value={convFromId}
                    items={units.map((u) => ({
                      value: u.id,
                      label: `${u.code} (${dimensionLabel[u.dimension] ?? u.dimension})`,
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
                          {u.code} ({dimensionLabel[u.dimension] ?? u.dimension})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={convToId}
                    items={units.map((u) => ({
                      value: u.id,
                      label: `${u.code} (${dimensionLabel[u.dimension] ?? u.dimension})`,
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
                          {u.code} ({dimensionLabel[u.dimension] ?? u.dimension})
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
        </TabsContent>

        {/* Tab: Ingredients Catalog */}
        <TabsContent value="ingredients" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Quản lý nguyên liệu chuẩn ({ingredientsList.length})</CardTitle>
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
                <Button type="submit" className="sm:col-span-2" disabled={creatingIng}>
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
                    value={ingSearch}
                    onChange={(e) => setIngSearch(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: `Tất cả (${ingredientsList.length})` },
                      { key: "pending", label: `Chờ xác minh (${pendingIngredientsCount})` },
                      {
                        key: "verified",
                        label: `Đã xác minh (${ingredientsList.length - pendingIngredientsCount})`,
                      },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setIngStatusFilter(chip.key)}
                      className={cn(
                        "cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors",
                        ingStatusFilter === chip.key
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
                    ingStatusFilter === "pending"
                      ? "Không còn nguyên liệu chờ xác minh"
                      : "Không tìm thấy nguyên liệu phù hợp"
                  }
                  description={
                    ingStatusFilter === "pending"
                      ? "Tất cả nguyên liệu chuẩn trong danh mục đều đã được xác minh."
                      : "Thử xóa bộ lọc hoặc tìm bằng từ khóa khác."
                  }
                />
              ) : (
                <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle">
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
                        onClick={() => setReviewIngredient(ing)}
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
                            ing.isVerified
                              ? toggleIngredientVerified(ing)
                              : setReviewIngredient(ing)
                          }
                        >
                          {ing.isVerified ? (
                            "Bỏ xác minh"
                          ) : (
                            <>
                              <Eye className="size-3.5" />
                              Xem & xác minh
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
                          onClick={() => setDeleteIngTarget(ing)}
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
        </TabsContent>

        {/* Tab: Recipes Moderation */}
        <TabsContent value="recipes" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Kiểm duyệt công thức nấu ăn ({recipes.length})</CardTitle>
              <CardDescription>
                Các công thức chờ duyệt luôn được xếp lên đầu. Bấm vào từng món để đọc đầy đủ nguyên
                liệu, nhãn dị ứng và cách làm trước khi duyệt.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    aria-label="Tìm công thức cần duyệt"
                    placeholder="Tìm theo tên món, người tạo hoặc nguyên liệu..."
                    value={recipeSearch}
                    onChange={(e) => setRecipeSearch(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: `Tất cả (${recipes.length})` },
                      { key: "pending", label: `Chờ duyệt (${pendingRecipesCount})` },
                      {
                        key: "approved",
                        label: `Đã duyệt (${recipes.length - pendingRecipesCount})`,
                      },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setRecipeStatusFilter(chip.key)}
                      className={cn(
                        "cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors",
                        recipeStatusFilter === chip.key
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

              {visibleRecipes.length === 0 ? (
                <EmptyState
                  compact
                  icon={ShieldCheck}
                  title={
                    recipeStatusFilter === "pending"
                      ? "Không còn công thức chờ duyệt"
                      : "Không tìm thấy công thức phù hợp"
                  }
                  description={
                    recipeStatusFilter === "pending"
                      ? "Tất cả công thức đã được kiểm duyệt đầy đủ."
                      : "Thử xóa từ khóa hoặc đổi bộ lọc trạng thái."
                  }
                />
              ) : (
                <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle">
                  {visibleRecipes.map((r) => (
                    <li
                      key={r.id}
                      className={cn(
                        "flex flex-col gap-2 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
                        r.isApproved
                          ? "bg-card hover:bg-surface-sunken/35"
                          : "bg-warning-subtle/35 hover:bg-warning-subtle/55"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setReviewRecipe(r)}
                        className="group flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left outline-none"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            r.isApproved ? "bg-success/60" : "bg-warning"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground group-hover:text-primary group-hover:underline">
                              {r.title}
                            </p>
                            <Badge variant={r.isApproved ? "success" : "warning"}>
                              {r.isApproved ? "Đã duyệt" : "Chờ duyệt"}
                            </Badge>
                            {r.isSystem ? (
                              <Badge variant="muted">Hệ thống</Badge>
                            ) : r.creatorName ? (
                              <Badge variant="default">Đóng góp: {r.creatorName}</Badge>
                            ) : null}
                            {(r.allergenTags?.length ?? 0) > 0 && (
                              <Badge variant="danger" className="text-[10px]">
                                {r.allergenTags?.length} dị ứng
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {r.description} · {r.prepMinutes} phút · {r.servings} khẩu phần ·{" "}
                            {r.ingredients?.length ?? 0} nguyên liệu
                          </p>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5 pl-4 sm:pl-0">
                        <Button
                          size="sm"
                          variant={r.isApproved ? "outline" : "default"}
                          onClick={() =>
                            r.isApproved ? toggleRecipeApproval(r) : setReviewRecipe(r)
                          }
                        >
                          {r.isApproved ? (
                            <>
                              <CheckCircle2 className="size-4" />
                              Gỡ duyệt
                            </>
                          ) : (
                            <>
                              <Eye className="size-4" />
                              Xem & duyệt
                            </>
                          )}
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Sửa chi tiết ${r.title}`}
                          title="Xem chi tiết công thức"
                          onClick={() => setReviewRecipe(r)}
                        >
                          <ChefHat className="size-4 text-muted-foreground" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Xóa công thức ${r.title}`}
                          onClick={() => setDeleteRecipeTarget(r)}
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
        </TabsContent>
      </Tabs>

      {/* Dialog: Tạo tài khoản */}
      <Dialog open={createUserOpen} onOpenChange={setCreateUserOpen}>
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
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-user-email">Email</Label>
                <Input
                  id="admin-user-email"
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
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
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-user-role">Vai trò</Label>
                  <Select
                    value={newUserRole}
                    items={{
                      owner: "Chủ hộ",
                      member: "Thành viên",
                      admin: "Quản trị viên",
                    }}
                    onValueChange={(val) => {
                      if (val) setNewUserRole(val as "owner" | "member" | "admin");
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
                <Button type="button" variant="outline" onClick={() => setCreateUserOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={creatingUser}>
                  {creatingUser ? "Đang tạo..." : "Tạo tài khoản"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Sửa danh mục */}
      <Dialog open={editCat !== null} onOpenChange={(open) => !open && setEditCat(null)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa danh mục thực phẩm</DialogTitle>
            <DialogDescription>
              Cập nhật tên, mẹo bảo quản và số ngày hạn dùng mặc định.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditCategory} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-cat-name">Tên danh mục</Label>
                <Input
                  id="edit-cat-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-cat-tip">Gợi ý bảo quản tối ưu</Label>
                <Textarea
                  id="edit-cat-tip"
                  value={editTip}
                  onChange={(e) => setEditTip(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-cat-days">Hạn dùng mặc định (ngày)</Label>
                <Input
                  id="edit-cat-days"
                  type="number"
                  min={1}
                  max={365}
                  value={editDays}
                  onChange={(e) => setEditDays(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditCat(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingCat}>
                  {savingCat ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Sửa tài khoản người dùng */}
      <Dialog
        open={editUserTarget !== null}
        onOpenChange={(open) => !open && setEditUserTarget(null)}
      >
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa tài khoản người dùng</DialogTitle>
            <DialogDescription>
              {editUserTarget
                ? `Email: ${editUserTarget.email}. Để trống mật khẩu nếu không muốn đặt lại.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditUser} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-user-name">Họ và tên</Label>
                <Input
                  id="edit-user-name"
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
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
                  value={editUserPassword}
                  onChange={(e) => setEditUserPassword(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditUserTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingUser}>
                  {savingUser ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dialog: Sửa nguyên liệu chuẩn */}
      <Dialog
        open={editIngTarget !== null}
        onOpenChange={(open) => !open && setEditIngTarget(null)}
      >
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
                  value={editIngName}
                  onChange={(e) => setEditIngName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-ing-cat">Danh mục</Label>
                  <Select
                    value={editIngCatId}
                    items={categories.map((c) => ({ value: c.id, label: c.name }))}
                    onValueChange={(val) => {
                      if (val) setEditIngCatId(val);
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
                    value={editIngUnitId}
                    items={units.map((u) => ({ value: u.id, label: u.label }))}
                    onValueChange={(val) => {
                      if (val) setEditIngUnitId(val);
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
                  value={editIngAliases}
                  onChange={(e) => setEditIngAliases(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditIngTarget(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingIng}>
                  {savingIng ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: Xác nhận xóa nguyên liệu chuẩn */}
      <AlertDialog
        open={deleteIngTarget !== null}
        onOpenChange={(open) => !open && setDeleteIngTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa nguyên liệu chuẩn?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa &ldquo;{deleteIngTarget?.name}&rdquo; khỏi danh mục nguyên liệu
              chuẩn?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteIngredient}>Xóa nguyên liệu</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog: Xóa tài khoản */}
      <AlertDialog
        open={deleteUserTarget !== null}
        onOpenChange={(open) => !open && setDeleteUserTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa tài khoản người dùng?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa tài khoản &ldquo;{deleteUserTarget?.email}&rdquo;? Hành động
              này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteUser}>Xóa tài khoản</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog: Xác nhận xóa danh mục */}
      <AlertDialog open={deleteCat !== null} onOpenChange={(open) => !open && setDeleteCat(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa danh mục thực phẩm?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa danh mục &ldquo;{deleteCat?.name}&rdquo;? Thao tác có thể bị từ
              chối nếu đang có thực phẩm sử dụng danh mục này.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteCategory}>Xóa danh mục</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog: Sửa đơn vị tính */}
      <Dialog
        open={editUnitTarget !== null}
        onOpenChange={(open) => !open && setEditUnitTarget(null)}
      >
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sửa đơn vị tính</DialogTitle>
            <DialogDescription>
              {editUnitTarget ? `Mã đơn vị: ${editUnitTarget.code}` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <form onSubmit={saveEditUnit} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-unit-label">Nhãn hiển thị</Label>
                <Input
                  id="edit-unit-label"
                  value={editUnitLabel}
                  onChange={(e) => setEditUnitLabel(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-unit-dim">Nhóm đo lường</Label>
                <Select
                  value={editUnitDimension}
                  items={{
                    mass: "Khối lượng",
                    volume: "Thể tích",
                    count: "Đếm",
                  }}
                  onValueChange={(val) => {
                    if (val) setEditUnitDimension(val as "mass" | "volume" | "count");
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
                <Button type="button" variant="outline" onClick={() => setEditUnitTarget(null)}>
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

      {/* AlertDialog: Xác nhận xóa đơn vị tính */}
      <AlertDialog
        open={deleteUnitTarget !== null}
        onOpenChange={(open) => !open && setDeleteUnitTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa đơn vị tính?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa đơn vị &ldquo;{deleteUnitTarget?.label}&rdquo;? Thao tác sẽ bị
              từ chối nếu đơn vị đang được tham chiếu.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteUnit}>Xóa đơn vị</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Sheet: Xem & xác minh nguyên liệu chuẩn */}
      <Sheet
        open={reviewIngredient !== null}
        onOpenChange={(open) => !open && setReviewIngredient(null)}
      >
        <SheetContent side="right" className="max-w-lg">
          {reviewIngredient && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <Badge variant={reviewIngredient.isVerified ? "success" : "warning"}>
                    {reviewIngredient.isVerified ? "Đã xác minh" : "Chờ xác minh"}
                  </Badge>
                  <Badge variant="muted">{reviewIngredient.categoryName}</Badge>
                </div>
                <SheetTitle className="text-xl">{reviewIngredient.name}</SheetTitle>
                <SheetDescription>
                  Kiểm tra danh mục, đơn vị mặc định và tên gọi khác (alias) trước khi xác minh.
                </SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-border-subtle bg-surface-sunken/50 p-4 text-sm">
                  <div>
                    <dt className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Tên chuẩn hóa (khớp AI)
                    </dt>
                    <dd className="mt-1 font-mono text-xs font-semibold text-foreground">
                      {reviewIngredient.normalizedName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Đơn vị mặc định
                    </dt>
                    <dd className="mt-1 font-semibold text-foreground">
                      {reviewIngredient.defaultUnitLabel}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Danh mục phân loại
                    </dt>
                    <dd className="mt-1 font-semibold text-foreground">
                      {reviewIngredient.categoryName}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Tên gọi khác / Alias ({reviewIngredient.aliases.length})
                  </h4>
                  {reviewIngredient.aliases.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Chưa có tên gọi khác. Bạn có thể bấm Chỉnh sửa để bổ sung alias giúp AI và bộ
                      lọc khớp chính xác hơn.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {reviewIngredient.aliases.map((alias) => (
                        <Badge key={alias} variant="default">
                          {alias}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <Alert variant={reviewIngredient.isVerified ? "success" : "warning"}>
                  <ShieldCheck className="size-4 shrink-0" />
                  <span className="text-xs">
                    {reviewIngredient.isVerified
                      ? "Nguyên liệu đã xác minh đang được dùng để tự động phân loại danh sách mua sắm và đối chiếu tồn kho."
                      : "Kiểm tra kỹ tránh trùng lặp với nguyên liệu đã có và đảm bảo đúng danh mục trước khi bấm Xác minh."}
                  </span>
                </Alert>

                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  <Button
                    className="flex-1"
                    variant={reviewIngredient.isVerified ? "outline" : "default"}
                    onClick={() => toggleIngredientVerified(reviewIngredient)}
                  >
                    <CheckCircle2 className="size-4" />
                    {reviewIngredient.isVerified ? "Bỏ xác minh" : "Xác minh nguyên liệu"}
                  </Button>
                  <Button variant="outline" onClick={() => openEditIngredient(reviewIngredient)}>
                    <Pencil className="size-4" />
                    Sửa
                  </Button>
                  <Button
                    variant="outline"
                    className="border-destructive/25 text-destructive hover:bg-destructive-subtle"
                    onClick={() => setDeleteIngTarget(reviewIngredient)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Sheet: Xem & kiểm duyệt công thức nấu ăn */}
      <Sheet open={reviewRecipe !== null} onOpenChange={(open) => !open && setReviewRecipe(null)}>
        <SheetContent side="right" className="max-w-lg">
          {reviewRecipe && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <Badge variant={reviewRecipe.isApproved ? "success" : "warning"}>
                    {reviewRecipe.isApproved ? "Đã duyệt" : "Chờ duyệt"}
                  </Badge>
                  {reviewRecipe.isSystem ? (
                    <Badge variant="muted">Hệ thống</Badge>
                  ) : reviewRecipe.creatorName ? (
                    <Badge variant="default">Đóng góp: {reviewRecipe.creatorName}</Badge>
                  ) : (
                    <Badge variant="default">Người dùng đóng góp</Badge>
                  )}
                </div>
                <SheetTitle className="text-xl">{reviewRecipe.title}</SheetTitle>
                <SheetDescription>{reviewRecipe.description}</SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-border-subtle bg-surface-sunken/50 p-3 text-center text-xs tabular-nums">
                  <div>
                    <p className="text-muted-foreground">Thời gian</p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-foreground">
                      <Clock className="size-3.5" />
                      {reviewRecipe.prepMinutes}p
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Khẩu phần</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {reviewRecipe.servings} người
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Lượt nấu</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {reviewRecipe.cookCount}
                    </p>
                  </div>
                </div>

                {(reviewRecipe.creatorEmail || reviewRecipe.createdAt) && (
                  <p className="text-xs text-muted-foreground">
                    {reviewRecipe.creatorEmail ? `Email gửi: ${reviewRecipe.creatorEmail}` : ""}
                    {reviewRecipe.creatorEmail && reviewRecipe.createdAt ? " · " : ""}
                    {reviewRecipe.createdAt
                      ? `Ngày tạo: ${new Date(reviewRecipe.createdAt).toLocaleDateString("vi-VN")}`
                      : ""}
                  </p>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Nhãn dị ứng & Ẩm thực
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(reviewRecipe.cuisineTags ?? []).map((tag) => (
                      <Badge key={`c-${tag}`} variant="default">
                        {tag}
                      </Badge>
                    ))}
                    {(reviewRecipe.allergenTags?.length ?? 0) > 0 ? (
                      reviewRecipe.allergenTags?.map((tag) => (
                        <Badge key={`a-${tag}`} variant="danger">
                          Dị ứng: {tag}
                        </Badge>
                      ))
                    ) : (
                      <Badge variant="muted">Không ghi nhận dị ứng</Badge>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Nguyên liệu ({reviewRecipe.ingredients?.length ?? 0})
                  </h4>
                  {(reviewRecipe.ingredients?.length ?? 0) === 0 ? (
                    <p className="text-xs text-muted-foreground">Chưa có danh sách nguyên liệu.</p>
                  ) : (
                    <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-surface-sunken/40">
                      {reviewRecipe.ingredients?.map((i) => (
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
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Hướng dẫn chế biến
                  </h4>
                  <div className="rounded-2xl border border-border-subtle bg-card p-4 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                    {reviewRecipe.instructions}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  <Button
                    className="flex-1"
                    variant={reviewRecipe.isApproved ? "outline" : "default"}
                    onClick={() => toggleRecipeApproval(reviewRecipe)}
                  >
                    <CheckCircle2 className="size-4" />
                    {reviewRecipe.isApproved ? "Gỡ duyệt công thức" : "Duyệt công thức"}
                  </Button>
                  <Button
                    variant="outline"
                    className="border-destructive/25 text-destructive hover:bg-destructive-subtle"
                    onClick={() => setDeleteRecipeTarget(reviewRecipe)}
                  >
                    <Trash2 className="size-4" />
                    Xóa
                  </Button>
                </div>
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* AlertDialog: Xác nhận xóa công thức */}
      <AlertDialog
        open={deleteRecipeTarget !== null}
        onOpenChange={(open) => !open && setDeleteRecipeTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa công thức nấu ăn?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn chắc chắn muốn xóa công thức &ldquo;{deleteRecipeTarget?.title}&rdquo;?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteRecipe}>Xóa công thức</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
