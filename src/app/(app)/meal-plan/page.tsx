"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input, Select } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateISO, formatDateVN, formatQuantity } from "@/lib/utils";

interface MealEntry {
  id: string;
  mealDate: string;
  mealSlot: string;
  servings: number;
  isCooked: boolean;
  recipeTitle: string;
  prepMinutes: number;
}
interface MealPlan {
  id: string;
  startDate: string;
  endDate: string;
  entries: MealEntry[];
}
interface RecipeOption {
  id: string;
  title: string;
}
interface MissingItem {
  name: string;
  requiredQty: number;
  inFridgeQty: number;
  missingQty: number;
  unitLabel: string;
}

const slotLabel: Record<string, string> = {
  breakfast: "Bữa sáng",
  lunch: "Bữa trưa",
  dinner: "Bữa tối",
  snack: "Bữa phụ",
};

export default function MealPlanPage() {
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [recipes, setRecipes] = useState<RecipeOption[]>([]);
  const [mealDate, setMealDate] = useState(formatDateISO(new Date()));
  const [mealSlot, setMealSlot] = useState("dinner");
  const [recipeId, setRecipeId] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [missingItems, setMissingItems] = useState<MissingItem[]>([]);

  const load = useCallback(async () => {
    const [pRes, rRes] = await Promise.all([
      fetch("/api/meal-plans"),
      fetch("/api/recipes"),
    ]);
    if (pRes.ok) {
      const pj = await pRes.json();
      setPlan(pj.data);
    }
    if (rRes.ok) {
      const rj = await rRes.json();
      setRecipes(rj.data);
      if (rj.data.length > 0 && !recipeId) setRecipeId(rj.data[0].id);
    }
  }, [recipeId]);

  useEffect(() => {
    load();
  }, [load]);

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!plan || !recipeId) return;
    setMessage(null);
    const res = await fetch(`/api/meal-plans/${plan.id}/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mealDate, mealSlot, recipeId, servings: 3 }),
    });
    if (res.ok) {
      setMessage("Đã thêm món vào thực đơn.");
      await load();
    }
  }

  async function deleteEntry(entryId: string) {
    const res = await fetch(`/api/meal-plans/entries/${entryId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMessage("Đã xóa món khỏi thực đơn.");
      await load();
    }
  }

  async function markCooked(entryId: string) {
    setMessage(null);
    const res = await fetch(`/api/meal-plans/entries/${entryId}/cook`, {
      method: "POST",
    });
    const json = await res.json();
    if (res.ok) {
      setMessage(
        `Đã đánh dấu nấu xong và tự động trừ ${json.data.deductedCount} nguyên liệu khỏi tủ lạnh.`
      );
      await load();
    }
  }

  async function openMissingPreview() {
    if (!plan) return;
    const res = await fetch(`/api/meal-plans/${plan.id}/missing-ingredients`);
    if (!res.ok) return;
    const json = await res.json();
    setMissingItems(json.data ?? []);
    setPreviewOpen(true);
  }

  async function confirmGenerateShopping() {
    if (!plan) return;
    setMessage(null);
    const res = await fetch(`/api/meal-plans/${plan.id}/generate-shopping-list`, {
      method: "POST",
    });
    const json = await res.json();
    if (res.ok) {
      setPreviewOpen(false);
      setMessage(
        `Đã tạo danh sách mua sắm mới với ${json.data.itemsAdded} nguyên liệu còn thiếu.`
      );
    } else {
      setMessage(json?.error?.message ?? "Không thể tạo danh sách mua sắm.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kế hoạch bữa ăn</h1>
          <p className="text-sm text-muted-foreground">
            Lập thực đơn tuần, xem trước nguyên liệu thiếu và tự động trừ kho khi đã nấu.
          </p>
        </div>
        <Button variant="secondary" onClick={openMissingPreview}>
          <ShoppingCart className="h-4 w-4" />
          Tạo danh sách mua nguyên liệu thiếu
        </Button>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Thêm món vào thực đơn</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addEntry} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <Input
              type="date"
              value={mealDate}
              onChange={(e) => setMealDate(e.target.value)}
              required
            />
            <Select value={mealSlot} onChange={(e) => setMealSlot(e.target.value)}>
              <option value="breakfast">Bữa sáng</option>
              <option value="lunch">Bữa trưa</option>
              <option value="dinner">Bữa tối</option>
              <option value="snack">Bữa phụ</option>
            </Select>
            <Select value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </Select>
            <Button type="submit">
              <Plus className="h-4 w-4" />
              Thêm món
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Thực đơn{" "}
            {plan ? `${formatDateVN(plan.startDate)} – ${formatDateVN(plan.endDate)}` : ""}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!plan || plan.entries.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Chưa có món ăn nào trong thực đơn tuần này.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {plan.entries.map((entry) => (
                <li
                  key={entry.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium">{entry.recipeTitle}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateVN(entry.mealDate)} ·{" "}
                      {slotLabel[entry.mealSlot] ?? entry.mealSlot} · {entry.prepMinutes} phút
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {entry.isCooked ? (
                      <Badge variant="success">Đã nấu xong</Badge>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => markCooked(entry.id)}>
                        <Check className="h-4 w-4" />
                        Đánh dấu đã nấu
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Xóa món khỏi thực đơn"
                      onClick={() => deleteEntry(entry.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Dialog: Xem trước nguyên liệu còn thiếu */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nguyên liệu còn thiếu so với tủ lạnh</DialogTitle>
            <DialogDescription>
              Xác nhận để hệ thống tự tạo danh sách mua sắm cho các món chưa nấu.
            </DialogDescription>
          </DialogHeader>

          {missingItems.length === 0 ? (
            <p className="text-sm text-emerald-700 py-4 text-center">
              Tủ lạnh đã đủ toàn bộ nguyên liệu cho thực đơn hiện tại!
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {missingItems.map((m, idx) => (
                <li key={idx} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Cần {formatQuantity(m.requiredQty)} {m.unitLabel} · Đang có{" "}
                      {formatQuantity(m.inFridgeQty)} {m.unitLabel}
                    </p>
                  </div>
                  <Badge variant="warning">
                    Thiếu {formatQuantity(m.missingQty)} {m.unitLabel}
                  </Badge>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end gap-2 pt-3">
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>
              Đóng
            </Button>
            {missingItems.length > 0 && (
              <Button onClick={confirmGenerateShopping}>Tạo danh sách mua sắm</Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
