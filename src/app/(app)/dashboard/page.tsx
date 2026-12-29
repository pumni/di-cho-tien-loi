import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Plus,
  Refrigerator,
  ShoppingCart,
  Sparkles,
} from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { fridgeService } from "@/modules/fridge/service";
import { shoppingService } from "@/modules/shopping/service";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  KpiValue,
  PageHeader,
  Progress,
} from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatDateVN, formatQuantity } from "@/lib/utils";

const locationLabel: Record<string, string> = {
  cooler: "Ngăn mát",
  freezer: "Ngăn đông",
  pantry: "Kệ khô",
};

export default async function DashboardPage() {
  const auth = await requireAuth();
  const [fridge, lists] = auth.householdId
    ? await Promise.all([
        fridgeService.listActive(auth.householdId),
        shoppingService.listByHousehold(auth.householdId, auth.userId),
      ])
    : [[], []];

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
    totalShoppingItems > 0
      ? Math.round((purchasedTotal / totalShoppingItems) * 100)
      : 0;

  const coolerCount = fridge.filter((i) => i.storageLocation === "cooler").length;
  const freezerCount = fridge.filter((i) => i.storageLocation === "freezer").length;
  const pantryCount = fridge.filter((i) => i.storageLocation === "pantry").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Xin chào, ${auth.fullName}!`}
        description="Tổng quan tủ lạnh, tiến độ mua sắm và thực phẩm cần dùng sớm."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/fridge">
              <Button variant="outline" size="sm">
                <Plus className="h-4 w-4" />
                Thêm thực phẩm
              </Button>
            </Link>
            <Link href="/ai-suggest">
              <Button size="sm">
                <Sparkles className="h-4 w-4" />
                Gợi ý món ăn AI
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Cards — calm, hairline, clickable */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/fridge"
          className="group outline-none focus-visible:ring-3 focus-visible:ring-ring/35 rounded-xl"
        >
          <Card variant="interactive" className="h-full">
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Trong tủ lạnh
              </CardTitle>
              <Refrigerator className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="space-y-2">
              <KpiValue>{fridge.length}</KpiValue>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {coolerCount} mát · {freezerCount} đông · {pantryCount} khô
                </span>
                <ArrowRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100 group-hover:text-primary" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link
          href="/fridge?expiryState=expiring"
          className="group outline-none focus-visible:ring-3 focus-visible:ring-ring/35 rounded-xl"
        >
          <Card variant="interactive" className="h-full">
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Sắp hết hạn (≤ 3 ngày)
              </CardTitle>
              <AlertTriangle
                className={`h-4 w-4 ${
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
                <ArrowRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100 group-hover:text-primary" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link
          href="/shopping"
          className="group outline-none focus-visible:ring-3 focus-visible:ring-ring/35 rounded-xl"
        >
          <Card variant="interactive" className="h-full">
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Cần mua
              </CardTitle>
              <ShoppingCart className="h-4 w-4 text-muted-foreground" />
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
                variant={
                  overallProgress === 100 && totalShoppingItems > 0
                    ? "success"
                    : "default"
                }
                aria-label="Tiến độ mua sắm tổng thể"
              />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Expiring Alerts — clean hairline rows with subtle status dot */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Sắp hết hạn</CardTitle>
              <CardDescription>
                Ưu tiên chế biến trước để tránh lãng phí.
              </CardDescription>
            </div>
            <Link
              href="/fridge?expiryState=expiring"
              className="text-xs font-medium text-primary hover:underline shrink-0"
            >
              Xem tủ lạnh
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
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                            isExpired ? "bg-destructive" : "bg-warning"
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {item.itemName}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                            {formatQuantity(item.quantity)} {item.unitLabel} ·{" "}
                            {locationLabel[item.storageLocation] ?? item.storageLocation} ·{" "}
                            HSD {formatDateVN(item.expiryDate)}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={isExpired ? "danger" : "warning"}
                        className="tabular-nums shrink-0"
                      >
                        {isExpired
                          ? `Quá hạn ${Math.abs(item.daysLeft)}n`
                          : item.daysLeft === 0
                            ? "Hôm nay"
                            : `Còn ${item.daysLeft}n`}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Recent Shopping Lists */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Danh sách mua sắm</CardTitle>
              <CardDescription>
                Tiến độ mua sắm gần đây của gia đình.
              </CardDescription>
            </div>
            <Link
              href="/shopping"
              className="text-xs font-medium text-primary hover:underline shrink-0"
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
                      <Plus className="h-4 w-4" />
                      Tạo danh sách
                    </Button>
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {lists.slice(0, 5).map((list) => {
                  const pct =
                    list.totalItems > 0
                      ? Math.round((list.purchasedCount / list.totalItems) * 100)
                      : 0;
                  const done =
                    list.totalItems > 0 && list.purchasedCount === list.totalItems;
                  return (
                    <li key={list.id} className="py-3 first:pt-1 last:pb-1">
                      <Link
                        href="/shopping"
                        className="block space-y-2 rounded-lg transition-colors hover:opacity-85"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {list.title}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                              {list.periodType === "weekly" ? "Theo tuần" : "Theo ngày"} ·{" "}
                              {formatDateVN(list.targetDate)}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-medium tabular-nums shrink-0 ${
                              done ? "text-success" : "text-muted-foreground"
                            }`}
                          >
                            {list.purchasedCount}/{list.totalItems} đã mua
                          </span>
                        </div>
                        <Progress
                          value={pct}
                          size="sm"
                          variant={done ? "success" : "default"}
                          aria-label={`Tiến độ ${list.title}`}
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quiet quick links bar (replaces loud AI promo card) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 shadow-soft">
        <p className="text-sm text-muted-foreground">
          {expiring.length > 0
            ? `Có ${expiring.length} nguyên liệu sắp hết hạn — bạn có thể xem gợi ý món ăn phù hợp hoặc xếp vào thực đơn tuần.`
            : "Lên lịch nấu ăn cho cả tuần hoặc để AI gợi ý món mới từ tủ lạnh hiện có."}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Link href="/meal-plan">
            <Button variant="outline" size="sm">
              <CalendarDays className="h-4 w-4" />
              Thực đơn tuần
            </Button>
          </Link>
          <Link href="/ai-suggest">
            <Button variant="secondary" size="sm">
              Gợi ý AI
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
