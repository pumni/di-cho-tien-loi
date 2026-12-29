import Link from "next/link";
import { AlertTriangle, Refrigerator, ShoppingCart, Sparkles } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { fridgeService } from "@/modules/fridge/service";
import { shoppingService } from "@/modules/shopping/service";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatDateVN, formatQuantity } from "@/lib/utils";

export default async function DashboardPage() {
  const auth = await requireAuth();
  const [fridge, lists] = auth.householdId
    ? await Promise.all([
        fridgeService.listActive(auth.householdId),
        shoppingService.listByHousehold(auth.householdId, auth.userId),
      ])
    : [[], []];

  const expiring = fridge.filter((i) => i.expiryState === "expiring" || i.expiryState === "expired");
  const unpurchasedTotal = lists.reduce(
    (sum, l) => sum + Math.max(0, l.totalItems - l.purchasedCount),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Xin chào, {auth.fullName}!
          </h1>
          <p className="text-sm text-muted-foreground">
            Tổng quan tủ lạnh, danh sách mua sắm và gợi ý món ăn hôm nay.
          </p>
        </div>
        <Link href="/ai-suggest">
          <Button>
            <Sparkles className="h-4 w-4" />
            Gợi ý món ăn AI
          </Button>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Thực phẩm trong tủ lạnh
            </CardTitle>
            <Refrigerator className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{fridge.length}</p>
            <p className="text-xs text-muted-foreground mt-1">lô thực phẩm đang hoạt động</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Sắp hết hạn (≤ 3 ngày)
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-amber-700">{expiring.length}</p>
            <p className="text-xs text-muted-foreground mt-1">cần ưu tiên sử dụng sớm</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Mặt hàng cần mua
            </CardTitle>
            <ShoppingCart className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{unpurchasedTotal}</p>
            <p className="text-xs text-muted-foreground mt-1">
              trong {lists.length} danh sách mua sắm
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Expiring Alerts & Recent Shopping */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Cảnh báo sắp hết hạn</CardTitle>
            <Link href="/fridge" className="text-xs text-primary font-medium hover:underline">
              Xem tủ lạnh
            </Link>
          </CardHeader>
          <CardContent>
            {expiring.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                Tất cả thực phẩm đều còn hạn tốt!
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {expiring.slice(0, 6).map((item) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{item.itemName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatQuantity(item.quantity)} {item.unitLabel} · HSD{" "}
                        {formatDateVN(item.expiryDate)}
                      </p>
                    </div>
                    <Badge variant={item.daysLeft < 0 ? "danger" : "warning"}>
                      {item.daysLeft < 0
                        ? `Quá hạn ${Math.abs(item.daysLeft)} ngày`
                        : item.daysLeft === 0
                          ? "Hết hạn hôm nay"
                          : `Còn ${item.daysLeft} ngày`}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Danh sách mua sắm gần đây</CardTitle>
            <Link href="/shopping" className="text-xs text-primary font-medium hover:underline">
              Quản lý
            </Link>
          </CardHeader>
          <CardContent>
            {lists.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                Chưa có danh sách mua sắm nào.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {lists.slice(0, 5).map((list) => (
                  <li key={list.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{list.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {list.periodType === "weekly" ? "Theo tuần" : "Theo ngày"} ·{" "}
                        {formatDateVN(list.targetDate)}
                      </p>
                    </div>
                    <Badge variant="default">
                      {list.purchasedCount}/{list.totalItems} đã mua
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
