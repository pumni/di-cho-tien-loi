"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface VerifiedSuggestion {
  title: string;
  description: string;
  prepMinutes: number;
  servings: number;
  usesExpiringItems: string[];
  availableIngredients: Array<{
    name: string;
    required: string;
    inFridge: string;
    isExpiringSoon: boolean;
  }>;
  missingIngredients: Array<{
    name: string;
    quantity: number;
    unitCode: string;
  }>;
  steps: string[];
}

const CUISINE_PRESETS = ["Việt Nam", "Nhật Bản", "Hàn Quốc", "Châu Á", "Eat Clean"];

export default function AiSuggestPage() {
  const [servings, setServings] = useState("3");
  const [maxPrepMinutes, setMaxPrepMinutes] = useState("40");
  const [cuisinePreference, setCuisinePreference] = useState("Việt Nam");
  const [extraAllergies, setExtraAllergies] = useState("");
  const [prioritizeExpiring, setPrioritizeExpiring] = useState(true);

  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<VerifiedSuggestion[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState<VerifiedSuggestion | null>(null);
  const [addingTitle, setAddingTitle] = useState<string | null>(null);

  async function fetchSuggestions(forceRefresh = false) {
    setLoading(true);
    setHasSearched(true);
    try {
      const res = await fetch("/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          servings: Number(servings),
          maxPrepMinutes: Number(maxPrepMinutes),
          cuisinePreference,
          prioritizeExpiring,
          extraAllergies: extraAllergies
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          forceRefresh,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setSource(json.data.source);
        setNotice(json.data.notice);
        setDisclaimer(json.data.disclaimer);
        setSuggestions(json.data.suggestions ?? []);
        toast.success(
          "Đã có gợi ý món ăn!",
          `Tìm thấy ${(json.data.suggestions ?? []).length} món phù hợp với tủ lạnh nhà bạn.`
        );
      } else {
        toast.error(json?.error?.message ?? "Không thể lấy gợi ý món ăn.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }

  async function addMissingToShopping(s: VerifiedSuggestion) {
    if (s.missingIngredients.length === 0) {
      toast.info(`Món "${s.title}" đã đủ nguyên liệu trong tủ lạnh!`);
      return;
    }
    setAddingTitle(s.title);
    try {
      const [catRes, listRes] = await Promise.all([
        fetch("/api/catalog"),
        fetch("/api/shopping-lists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: `Nguyên liệu cho món: ${s.title}`,
            periodType: "daily",
          }),
        }),
      ]);
      if (!catRes.ok || !listRes.ok) {
        toast.error("Không thể tạo danh sách mua sắm.");
        return;
      }
      const catJson = await catRes.json();
      const listJson = await listRes.json();
      const defaultCat = catJson.data.categories[0];
      const units = catJson.data.units as Array<{ id: string; code: string }>;
      const listId = listJson.data.id;

      for (const m of s.missingIngredients) {
        const unitObj = units.find((u) => u.code === m.unitCode) ?? units[0];
        await fetch(`/api/shopping-lists/${listId}/items`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemName: m.name,
            quantity: m.quantity,
            categoryId: defaultCat.id,
            unitId: unitObj.id,
          }),
        });
      }
      toast.success(
        "Đã thêm vào danh sách mua sắm",
        `${s.missingIngredients.length} nguyên liệu thiếu cho món "${s.title}".`
      );
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setAddingTitle(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gợi ý món ăn thông minh (AI)"
        description="Kết hợp Gemini AI với hậu xử lý đối chiếu tủ lạnh thực tế, lọc dị ứng cứng và tự động Fallback khi cần."
      />

      {/* Constraints card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Tùy chỉnh ràng buộc bữa ăn</CardTitle>
              <CardDescription>Dị ứng lưu trong Cài đặt luôn được áp dụng tự động.</CardDescription>
            </div>
            {source && (
              <Badge
                variant={
                  source === "gemini" ? "success" : source === "cache" ? "default" : "warning"
                }
              >
                Nguồn:{" "}
                {source === "gemini"
                  ? "Gemini AI"
                  : source === "cache"
                    ? "Cache"
                    : "Rule-based Fallback"}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="ai-servings">Khẩu phần (người)</Label>
              <Input
                id="ai-servings"
                type="number"
                min={1}
                max={20}
                value={servings}
                onChange={(e) => setServings(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-time">Thời gian tối đa (phút)</Label>
              <Input
                id="ai-time"
                type="number"
                min={10}
                max={180}
                value={maxPrepMinutes}
                onChange={(e) => setMaxPrepMinutes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-cuisine">Khẩu vị ưu tiên</Label>
              <Input
                id="ai-cuisine"
                value={cuisinePreference}
                onChange={(e) => setCuisinePreference(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-allergies">Dị ứng thêm (phẩy để tách)</Label>
              <Input
                id="ai-allergies"
                placeholder="tôm, sữa, đậu phộng..."
                value={extraAllergies}
                onChange={(e) => setExtraAllergies(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Gợi ý nhanh:
            </span>
            {CUISINE_PRESETS.map((preset) => {
              const active = cuisinePreference === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCuisinePreference(preset)}
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-primary/30 bg-secondary text-secondary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-border-subtle pt-2 sm:flex-row sm:items-center">
            <label
              htmlFor="prioritize-expiring"
              className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground select-none"
            >
              <Checkbox
                id="prioritize-expiring"
                checked={prioritizeExpiring}
                onCheckedChange={(checked) => setPrioritizeExpiring(checked)}
              />
              Ưu tiên tận dụng thực phẩm sắp hết hạn (≤ 3 ngày)
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => fetchSuggestions(true)}
              >
                <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
                Gợi ý mới (bỏ cache)
              </Button>
              <Button size="sm" disabled={loading} onClick={() => fetchSuggestions(false)}>
                <Sparkles className="h-4 w-4" />
                {loading ? "Đang phân tích tủ lạnh..." : "Gợi ý món ăn"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {notice && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </Alert>
      )}

      {/* States: Loading / Initial Empty / Results */}
      {loading ? (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 animate-pulse text-primary" />
            Đang đối chiếu tủ lạnh thực tế và lọc an toàn dị ứng...
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i}>
                <CardHeader className="space-y-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-3 w-3/4" />
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <Skeleton className="h-8 w-full rounded-xl" />
                  <Skeleton className="h-9 w-full rounded-xl" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : !hasSearched ? (
        <EmptyState
          icon={Sparkles}
          title="Sẵn sàng lên thực đơn từ tủ lạnh nhà bạn"
          description="Nhấn “Gợi ý món ăn” để AI phân tích tồn kho thực tế, ưu tiên nguyên liệu sắp hết hạn và gợi ý các món phù hợp khẩu vị."
          action={
            <p className="text-xs text-muted-foreground">
              Ưu tiên đồ ≤ 3 ngày · Lọc dị ứng cứng · Đối chiếu kho thực tế
            </p>
          }
        />
      ) : suggestions.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="Chưa tìm thấy món phù hợp"
          description="Thử nới lỏng thời gian chế biến, khẩu vị hoặc bấm Gợi ý mới (bỏ cache)."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {suggestions.map((s) => (
            <Card key={s.title} className="flex flex-col transition-shadow hover:shadow-elevated">
              <CardHeader className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-lg leading-snug">{s.title}</CardTitle>
                  <div className="flex shrink-0 items-center gap-2.5 pt-0.5 text-xs text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {s.prepMinutes}p
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {s.servings}
                    </span>
                  </div>
                </div>
                <CardDescription className="line-clamp-2">{s.description}</CardDescription>

                {s.usesExpiringItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {s.usesExpiringItems.map((name) => (
                      <Badge key={name} variant="warning">
                        Ưu tiên sắp hết hạn: {name}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardHeader>

              <CardContent className="mt-auto space-y-3">
                <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs">
                  <span className="text-muted-foreground tabular-nums">
                    Đang có{" "}
                    <strong className="text-foreground">{s.availableIngredients.length}</strong>{" "}
                    nguyên liệu
                  </span>
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      s.missingIngredients.length === 0 ? "text-success" : "text-warning"
                    )}
                  >
                    {s.missingIngredients.length === 0
                      ? "Đủ đồ trong tủ"
                      : `Thiếu ${s.missingIngredients.length} món`}
                  </span>
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setActiveSuggestion(s)}
                  >
                    <ChefHat className="h-4 w-4" />
                    Xem cách làm
                  </Button>
                  <Button
                    size="sm"
                    variant={s.missingIngredients.length > 0 ? "secondary" : "ghost"}
                    disabled={addingTitle === s.title || s.missingIngredients.length === 0}
                    onClick={() => addMissingToShopping(s)}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {addingTitle === s.title
                      ? "Đang thêm..."
                      : s.missingIngredients.length > 0
                        ? "Mua đồ thiếu"
                        : "Đã đủ đồ"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {disclaimer && <p className="pt-1 text-center text-xs text-muted-foreground">{disclaimer}</p>}

      {/* Sheet: Full Recipe Suggestion Detail */}
      <Sheet
        open={activeSuggestion !== null}
        onOpenChange={(open) => !open && setActiveSuggestion(null)}
      >
        <SheetContent side="right" className="max-w-lg">
          {activeSuggestion && (
            <>
              <SheetHeader className="border-b border-border-subtle pr-12">
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <Badge variant="default">
                    <Sparkles className="h-3 w-3" /> Gợi ý AI
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <Clock className="h-3.5 w-3.5" /> {activeSuggestion.prepMinutes} phút
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <Users className="h-3.5 w-3.5" /> {activeSuggestion.servings} khẩu phần
                  </span>
                </div>
                <SheetTitle className="text-xl">{activeSuggestion.title}</SheetTitle>
                <SheetDescription>{activeSuggestion.description}</SheetDescription>
              </SheetHeader>

              <SheetBody className="space-y-5 py-5">
                {activeSuggestion.usesExpiringItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeSuggestion.usesExpiringItems.map((name) => (
                      <Badge key={name} variant="warning">
                        Ưu tiên sắp hết hạn: {name}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-success uppercase">
                    Nguyên liệu đang có ({activeSuggestion.availableIngredients.length})
                  </h4>
                  {activeSuggestion.availableIngredients.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Không có</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {activeSuggestion.availableIngredients.map((a) => (
                        <li
                          key={a.name}
                          className="flex items-center justify-between gap-2 rounded-xl border border-success/20 bg-success-subtle/50 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-foreground">{a.name}</span>
                          <span className="text-muted-foreground tabular-nums">
                            cần {a.required} · có {a.inFridge}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-warning uppercase">
                    Nguyên liệu cần mua thêm ({activeSuggestion.missingIngredients.length})
                  </h4>
                  {activeSuggestion.missingIngredients.length === 0 ? (
                    <Alert variant="success">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Tủ lạnh đã đủ toàn bộ nguyên liệu cho món này!</span>
                    </Alert>
                  ) : (
                    <ul className="space-y-1.5">
                      {activeSuggestion.missingIngredients.map((m) => (
                        <li
                          key={m.name}
                          className="flex items-center justify-between gap-2 rounded-xl border border-warning/25 bg-warning-subtle/50 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-foreground">{m.name}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {m.quantity} {m.unitCode}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-foreground uppercase">
                    Các bước chế biến
                  </h4>
                  <ol className="space-y-2.5">
                    {activeSuggestion.steps.map((step, idx) => (
                      <li key={step} className="flex gap-3 text-sm leading-relaxed">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="text-foreground/90">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {activeSuggestion.missingIngredients.length > 0 && (
                  <Button
                    className="w-full"
                    disabled={addingTitle === activeSuggestion.title}
                    onClick={() => addMissingToShopping(activeSuggestion)}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {addingTitle === activeSuggestion.title
                      ? "Đang thêm..."
                      : `Thêm ${activeSuggestion.missingIngredients.length} nguyên liệu thiếu vào danh sách mua`}
                  </Button>
                )}
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
