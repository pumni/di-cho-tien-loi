"use client";

import { useEffect, useState } from "react";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";

interface SummaryData {
  range: string;
  totals: { purchase: number; consume: number; waste: number };
  wasteRate: number;
  byCategory: Array<{ category: string; purchase: number; consume: number; waste: number }>;
  timeline: Array<{ date: string; purchase: number; consume: number; waste: number }>;
}

export default function ReportsPage() {
  const [range, setRange] = useState<"week" | "month">("month");
  const [data, setData] = useState<SummaryData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/reports/summary?range=${range}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => setData(j.data))
      .catch(() => {});
    return () => controller.abort();
  }, [range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Báo cáo & Thống kê</h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi số lượt mua sắm, tiêu thụ và tỷ lệ thực phẩm lãng phí do hết hạn.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={range === "week" ? "default" : "outline"}
            onClick={() => setRange("week")}
          >
            7 ngày
          </Button>
          <Button
            size="sm"
            variant={range === "month" ? "default" : "outline"}
            onClick={() => setRange("month")}
          >
            30 ngày
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-muted-foreground">Đã mua</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">{data?.totals.purchase ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-muted-foreground">Đã tiêu thụ</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-emerald-700">{data?.totals.consume ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-muted-foreground">Lãng phí (hết hạn)</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-red-600">{data?.totals.waste ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-muted-foreground">Tỷ lệ lãng phí</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-amber-700">{data?.wasteRate ?? 0}%</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Phân bố theo danh mục thực phẩm</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.byCategory ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="category" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="purchase" name="Đã mua" fill="#15803d" radius={[4, 4, 0, 0]} />
              <Bar dataKey="consume" name="Đã dùng" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              <Bar dataKey="waste" name="Lãng phí" fill="#dc2626" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Xu hướng mua sắm, tiêu thụ & lãng phí theo thời gian</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {(data?.timeline ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-20 text-center">
              Chưa có dữ liệu giao dịch trong khoảng thời gian này.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.timeline ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="purchase" name="Đã mua" stroke="#15803d" strokeWidth={2} />
                <Line type="monotone" dataKey="consume" name="Đã dùng" stroke="#0ea5e9" strokeWidth={2} />
                <Line type="monotone" dataKey="waste" name="Lãng phí" stroke="#dc2626" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
