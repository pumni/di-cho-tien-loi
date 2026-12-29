"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  Flame,
  ShoppingCart,
  Trash2,
  TrendingUp,
  Utensils,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  KpiValue,
  PageHeader,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/primitives";

interface SummaryData {
  range: string;
  totals: { purchase: number; consume: number; waste: number };
  wasteRate: number;
  byCategory: Array<{
    category: string;
    purchase: number;
    consume: number;
    waste: number;
  }>;
  timeline: Array<{
    date: string;
    purchase: number;
    consume: number;
    waste: number;
  }>;
}

const tooltipContentStyle = {
  backgroundColor: "var(--card)",
  borderColor: "var(--border)",
  borderRadius: "12px",
  boxShadow: "var(--shadow-elevated)",
  fontSize: "12px",
  color: "var(--foreground)",
};

export default function ReportsPage() {
  const [range, setRange] = useState<"week" | "month">("month");
  const [data, setData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/reports/summary?range=${range}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => setData(j.data ?? null))
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [range]);

  const byCategory = data?.byCategory ?? [];
  const timeline = data?.timeline ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Báo cáo & Thống kê"
        description="Theo dõi số lượt mua sắm, tiêu thụ và tỷ lệ thực phẩm lãng phí do hết hạn theo thời gian."
        action={
          <Tabs
            value={range}
            onValueChange={(v) => setRange(v as "week" | "month")}
          >
            <TabsList>
              <TabsTrigger value="week">7 ngày</TabsTrigger>
              <TabsTrigger value="month">30 ngày</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Đã mua
            </CardTitle>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-primary">
              <ShoppingCart className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue className="text-primary">
                {data?.totals.purchase ?? 0}
              </KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Đã tiêu thụ
            </CardTitle>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-storage-cooler-subtle text-storage-cooler">
              <Utensils className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue className="text-storage-cooler">
                {data?.totals.consume ?? 0}
              </KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Lãng phí (hết hạn)
            </CardTitle>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-destructive-subtle text-destructive">
              <Trash2 className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <KpiValue className="text-destructive">
                {data?.totals.waste ?? 0}
              </KpiValue>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Tỷ lệ lãng phí
            </CardTitle>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warning-subtle text-warning">
              <Flame className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <KpiValue className="text-warning">{data?.wasteRate ?? 0}%</KpiValue>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Category BarChart */}
      <Card>
        <CardHeader>
          <CardTitle>Phân bố theo danh mục thực phẩm</CardTitle>
          <CardDescription>
            So sánh số lượt mua, sử dụng và bỏ đi giữa các nhóm thực phẩm.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : byCategory.length === 0 ? (
            <EmptyState
              compact
              icon={BarChart3}
              title="Chưa có dữ liệu theo danh mục"
              description="Khi bạn nhập kho, tiêu thụ hoặc ghi nhận lãng phí, biểu đồ sẽ tự động hiển thị ở đây."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCategory} barGap={4}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-subtle)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipContentStyle}
                    cursor={{ fill: "var(--surface-sunken)", opacity: 0.6 }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  <Bar
                    dataKey="purchase"
                    name="Đã mua"
                    fill="var(--chart-1)"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="consume"
                    name="Đã dùng"
                    fill="var(--chart-2)"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="waste"
                    name="Lãng phí"
                    fill="var(--chart-3)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Timeline LineChart */}
      <Card>
        <CardHeader>
          <CardTitle>Xu hướng mua sắm, tiêu thụ & lãng phí</CardTitle>
          <CardDescription>
            Biến động giao dịch trong {range === "week" ? "7 ngày" : "30 ngày"} gần đây.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : timeline.length === 0 ? (
            <EmptyState
              compact
              icon={TrendingUp}
              title="Chưa có dữ liệu giao dịch"
              description="Chưa ghi nhận hoạt động nào trong khoảng thời gian đã chọn."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeline}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-subtle)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipContentStyle} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  <Line
                    type="monotone"
                    dataKey="purchase"
                    name="Đã mua"
                    stroke="var(--chart-1)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="consume"
                    name="Đã dùng"
                    stroke="var(--chart-2)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="waste"
                    name="Lãng phí"
                    stroke="var(--chart-3)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
