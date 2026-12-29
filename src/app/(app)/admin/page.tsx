"use client";

import {
  AlertTriangle,
  BookOpen,
  Carrot,
  FolderOpen,
  Refrigerator,
  Ruler,
  Sparkles,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminCategoriesTab } from "@/components/admin/admin-categories-tab";
import { AdminIngredientsTab } from "@/components/admin/admin-ingredients-tab";
import { AdminRecipesTab } from "@/components/admin/admin-recipes-tab";
import { AdminUnitsTab } from "@/components/admin/admin-units-tab";
import { AdminUsersTab } from "@/components/admin/admin-users-tab";
import type {
  AdminCategory,
  AdminIngredient,
  AdminMetrics,
  AdminRecipe,
  AdminUnitConversion,
  AdminUnitItem,
  AdminUser,
} from "@/components/admin/types";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiValue, PageHeader } from "@/components/ui/page-header";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function AdminPage() {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [units, setUnits] = useState<AdminUnitItem[]>([]);
  const [conversions, setConversions] = useState<AdminUnitConversion[]>([]);
  const [recipes, setRecipes] = useState<AdminRecipe[]>([]);
  const [ingredientsList, setIngredientsList] = useState<AdminIngredient[]>([]);
  const [activeTab, setActiveTab] = useState("users");
  const [ingStatusFilter, setIngStatusFilter] = useState<"all" | "pending" | "verified">("all");
  const [recipeStatusFilter, setRecipeStatusFilter] = useState<"all" | "pending" | "approved">(
    "all"
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [mRes, uRes, cRes, rRes, unRes, meRes, ingRes] = await Promise.all([
        fetch("/api/admin/metrics"),
        fetch("/api/admin/users"),
        fetch("/api/admin/categories"),
        fetch("/api/recipes?includeUnapproved=true"),
        fetch("/api/admin/units"),
        fetch("/api/auth/me"),
        fetch("/api/admin/ingredients"),
      ]);
      if (mRes.status === 403 || uRes.status === 403) {
        setError("Trang này chỉ dành cho Quản trị viên (Admin).");
        return;
      }
      if (mRes.ok) setMetrics((await mRes.json()).data);
      if (uRes.ok) setUsers((await uRes.json()).data);
      if (cRes.ok) setCategories((await cRes.json()).data);
      if (rRes.ok) setRecipes((await rRes.json()).data);
      if (unRes.ok) {
        const unJson = await unRes.json();
        setUnits(unJson.data?.units ?? []);
        setConversions(unJson.data?.conversions ?? []);
      }
      if (meRes.ok) setCurrentUserId((await meRes.json()).data?.userId ?? null);
      if (ingRes.ok) setIngredientsList((await ingRes.json()).data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pendingRecipesCount = useMemo(() => recipes.filter((r) => !r.isApproved).length, [recipes]);
  const pendingIngredientsCount = useMemo(
    () => ingredientsList.filter((i) => !i.isVerified).length,
    [ingredientsList]
  );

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
            <CardTitle className="text-sm">Hiệu suất &amp; Nhật ký lỗi AI</CardTitle>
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

        <TabsContent value="users" className="mt-4">
          <AdminUsersTab
            users={users}
            loading={loading}
            currentUserId={currentUserId}
            onReload={load}
          />
        </TabsContent>

        <TabsContent value="categories" className="mt-4">
          <AdminCategoriesTab categories={categories} loading={loading} onReload={load} />
        </TabsContent>

        <TabsContent value="units" className="mt-4">
          <AdminUnitsTab units={units} conversions={conversions} onReload={load} />
        </TabsContent>

        <TabsContent value="ingredients" className="mt-4">
          <AdminIngredientsTab
            ingredients={ingredientsList}
            categories={categories}
            units={units}
            statusFilter={ingStatusFilter}
            setStatusFilter={setIngStatusFilter}
            onReload={load}
          />
        </TabsContent>

        <TabsContent value="recipes" className="mt-4">
          <AdminRecipesTab
            recipes={recipes}
            statusFilter={recipeStatusFilter}
            setStatusFilter={setRecipeStatusFilter}
            onReload={load}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
