import { and, eq } from "drizzle-orm";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coffee,
  Cookie,
  Moon,
  Plus,
  Refrigerator,
  ShoppingCart,
  Sparkles,
  Sun,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiValue, PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { db } from "@/db";
import { mealPlanEntries, mealPlans, recipes } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";
import { fridgeService } from "@/modules/fridge/service";
import { shoppingService } from "@/modules/shopping/service";

const locationLabel: Record<string, string> = {
  cooler: "Ngăn mát",
  freezer: "Ngăn đông",
  pantry: "Kệ khô",
};

const slotOrder: Record<string, number> = {
  breakfast: 0,
  lunch: 1,
  dinner: 2,
  snack: 3,
};

const slotMeta: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  breakfast: { label: "Sáng", icon: Coffee },
  lunch: { label: "Trưa", icon: Sun },
  dinner: { label: "Tối", icon: Moon },
  snack: { label: "Phụ", icon: Cookie },
};

export default async function DashboardPage() {
  const auth = await requireAuth();
  const todayISO = formatDateISO(new Date());

  const [fridge, lists, todayMeals] = auth.householdId
    ? await Promise.all([
        fridgeService.listActive(auth.householdId),
        shoppingService.listByHousehold(auth.householdId, auth.userId),
        db
          .select({
            id: mealPlanEntries.id,
            mealSlot: mealPlanEntries.mealSlot,
            servings: mealPlanEntries.servings,
            isCooked: mealPlanEntries.isCooked,
            recipeTitle: recipes.title,
            prepMinutes: recipes.prepMinutes,
          })
          .from(mealPlanEntries)
          .innerJoin(mealPlans, eq(mealPlanEntries.mealPlanId, mealPlans.id))
          .innerJoin(recipes, eq(mealPlanEntries.recipeId, recipes.id))
          .where(
            and(eq(mealPlans.householdId, auth.householdId), eq(mealPlanEntries.mealDate, todayISO))
          ),
      ])
    : [[], [], []];

  const sortedTodayMeals = [...todayMeals].sort(
    (a, b) => (slotOrder[a.mealSlot] ?? 9) - (slotOrder[b.mealSlot] ?? 9)
  );

  const expiring = fridge.filter(
    (i) => i.expiryState === "expiring" || i.expiryState === "expired"
  );
  const expiredCount = fridge.filter((i) => i.expiryState === "expired").length;
  const unpurchasedTotal = lists.reduce(
    (sum, l) => sum + Math.max(0, l.totalItems - l.purchasedCount),
    0
  );
  const totalShoppingItems = lists.reduce((sum, l) => sum + l.totalItems, 0);
  const purchasedTotal = lists.reduce((sum, l) => sum + l.purchasedCount, 0);
  const overallProgress =
    totalShoppingItems > 0 ? Math.round((purchasedTotal / totalShoppingItems) * 100) : 0;

  const coolerCount = fridge.filter((i) => i.storageLocation === "cooler").length;
  const freezerCount = fridge.filter((i) => i.storageLocation === "freezer").length;
  const pantryCount = fridge.filter((i) => i.storageLocation === "pantry").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Xin chào, ${auth.fullName}!`}
        description="Tổng quan tủ lạnh, thực đơn hôm nay và thực phẩm cần ưu tiên chế biến."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/fridge?action=add">
              <Button variant="outline" size="sm">
                <Plus className="size-4" />
                Thêm thực phẩm
              </Button>
            </Link>
            <Link href="/ai-suggest">
              <Button size="sm">
                <Sparkles className="size-4" />
                Gợi ý món ăn AI
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Strip — calm, hairline, clickable */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link
          href="/fridge"
          className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
        >
          <Card variant="interactive" className="h-full">
            <CardHeader className="flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Trong tủ lạnh
              </CardTitle>
              <Refrigerator className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="space-y-2">
              <KpiValue>{fridge.length}</KpiValue>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {coolerCount} mát · {freezerCount} đông · {pantryCount} khô
                </span>
                <ArrowRight className="size-3.5 opacity-60 group-hover:text-primary group-hover:opacity-100" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link
          href="/fridge?expiryState=expiring"
          className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
        >
          <Card variant="interactive" className="h-full">
            <CardHeader className="flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Sắp hết hạn (≤ 3 ngày)
              </CardTitle>
              <AlertTriangle
                className={`size-4 ${
                  expiring.length > 0 ? "text-warning" : "text-muted-foreground"
                }`}
              />
            </CardHeader>
            <CardContent className="space-y-2">
              <KpiValue className={expiring.length > 0 ? "text-warning" : "text-foreground"}>
                {expiring.length}
              </KpiValue>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {expiredCount > 0
                    ? `gồm ${expiredCount} món quá hạn`
                    : expiring.length > 0
                      ? "cần ưu tiên sử dụng"
                      : "tất cả đều còn hạn tốt"}
                </span>
                <ArrowRight className="size-3.5 opacity-60 group-hover:text-primary group-hover:opacity-100" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link
          href="/shopping"
          className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
        >
          <Card variant="interactive" className="h-full">
            <CardHeader className="flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Cần mua</CardTitle>
              <ShoppingCart className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <KpiValue>{unpurchasedTotal}</KpiValue>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {overallProgress}% hoàn tất
                </span>
              </div>
              <Progress
                value={overallProgress}
                size="sm"
                variant={overallProgress === 100 && totalShoppingItems > 0 ? "success" : "default"}
                aria-label="Tiến độ mua sắm tổng thể"
              />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Bento Workspace: Expiring Action List (7) + Today's Meals (5) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Cần xử lý sớm</CardTitle>
              <CardDescription>
                Ưu tiên chế biến thực phẩm sắp hết hạn để giảm lãng phí.
              </CardDescription>
            </div>
            <Link
              href="/fridge?expiryState=expiring"
              className="shrink-0 text-xs font-medium text-primary hover:underline"
            >
              Xem tất cả
            </Link>
          </CardHeader>
          <CardContent>
            {expiring.length === 0 ? (
              <EmptyState
                compact
                icon={CheckCircle2}
                title="Không có thực phẩm sắp hết hạn"
                description="Tất cả các món trong tủ lạnh đều còn hạn tốt."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {expiring.slice(0, 6).map((item) => {
                  const isExpired = item.daysLeft < 0;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 py-3 first:pt-1 last:pb-1 sm:flex-nowrap"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 size-2 shrink-0 rounded-full ${
                            isExpired ? "bg-destructive" : "bg-warning"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-medium text-foreground">
                              {item.itemName}
                            </p>
                            <Badge
                              variant={isExpired ? "danger" : "warning"}
                              className="px-1.5 py-0 text-[10px] tabular-nums"
                            >
                              {isExpired
                                ? `Quá hạn ${Math.abs(item.daysLeft)}n`
                                : item.daysLeft === 0
                                  ? "Hôm nay"
                                  : `Còn ${item.daysLeft}n`}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                            {formatQuantity(item.quantity)} {item.unitLabel} ·{" "}
                            {locationLabel[item.storageLocation] ?? item.storageLocation} · HSD{" "}
                            {formatDateVN(item.expiryDate)}
                          </p>
                        </div>
                      </div>
                      <div className="ml-4 flex shrink-0 items-center gap-1.5 sm:ml-0">
                        {!isExpired && (
                          <Link href={`/recipes?q=${encodeURIComponent(item.itemName)}`}>
                            <Button variant="secondary" size="xs">
                              Tìm món
                            </Button>
                          </Link>
                        )}
                        <Link href={`/fridge?q=${encodeURIComponent(item.itemName)}`}>
                          <Button variant="outline" size="xs">
                            Xử lý
                          </Button>
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Today's Meals Bento Card */}
        <Card className="flex flex-col lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Thực đơn hôm nay</CardTitle>
              <CardDescription>{formatDateVN(todayISO)}</CardDescription>
            </div>
            <Link
              href="/meal-plan"
              className="shrink-0 text-xs font-medium text-primary hover:underline"
            >
              Mở lịch tuần
            </Link>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            {sortedTodayMeals.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarDays}
                title="Chưa lên lịch bữa hôm nay"
                description="Chọn nhanh món từ kho công thức hoặc để AI gợi ý theo tủ lạnh."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link href="/meal-plan">
                      <Button variant="outline" size="xs">
                        <Plus className="size-3.5" />
                        Lên thực đơn
                      </Button>
                    </Link>
                    <Link href="/ai-suggest">
                      <Button size="xs">
                        <Sparkles className="size-3.5" />
                        Gợi ý AI
                      </Button>
                    </Link>
                  </div>
                }
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {sortedTodayMeals.map((meal) => {
                  const meta = slotMeta[meal.mealSlot] ?? { label: meal.mealSlot, icon: Sun };
                  const SlotIcon = meta.icon;
                  return (
                    <li
                      key={meal.id}
                      className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0.5 last:pb-0.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-muted-foreground">
                          <SlotIcon className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {meal.recipeTitle}
                          </p>
                          <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                            <span>{meta.label}</span>
                            <span aria-hidden="true">·</span>
                            <Clock className="size-3" />
                            <span>{meal.prepMinutes}p</span>
                          </p>
                        </div>
                      </div>
                      {meal.isCooked ? (
                        <Badge variant="success" className="shrink-0">
                          Đã nấu
                        </Badge>
                      ) : (
                        <Link href="/meal-plan" className="shrink-0">
                          <Button variant="ghost" size="xs" className="text-primary">
                            Chi tiết
                          </Button>
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Shopping Lists */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Danh sách mua sắm gần đây</CardTitle>
            <CardDescription>Tiến độ đi chợ của cả gia đình.</CardDescription>
          </div>
          <Link
            href="/shopping"
            className="shrink-0 text-xs font-medium text-primary hover:underline"
          >
            Quản lý
          </Link>
        </CardHeader>
        <CardContent>
          {lists.length === 0 ? (
            <EmptyState
              compact
              icon={ShoppingCart}
              title="Chưa có danh sách mua sắm"
              description="Tạo danh sách mới để cả nhà cùng theo dõi đồ cần mua."
              action={
                <Link href="/shopping">
                  <Button size="sm">
                    <Plus className="size-4" />
                    Tạo danh sách
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {lists.slice(0, 3).map((list) => {
                const pct =
                  list.totalItems > 0
                    ? Math.round((list.purchasedCount / list.totalItems) * 100)
                    : 0;
                const done = list.totalItems > 0 && list.purchasedCount === list.totalItems;
                return (
                  <Link
                    key={list.id}
                    href="/shopping"
                    className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-sunken/35 p-3.5 transition-colors hover:border-primary/35 hover:bg-surface-sunken/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{list.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          {list.periodType === "weekly" ? "Theo tuần" : "Theo ngày"} ·{" "}
                          {formatDateVN(list.targetDate)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-medium tabular-nums ${
                          done ? "text-success" : "text-muted-foreground"
                        }`}
                      >
                        {list.purchasedCount}/{list.totalItems}
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      size="sm"
                      variant={done ? "success" : "default"}
                      aria-label={`Tiến độ ${list.title}`}
                    />
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
