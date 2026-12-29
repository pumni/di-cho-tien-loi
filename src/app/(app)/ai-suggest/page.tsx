"use client";

import { useState } from "react";
import { AlertTriangle, Clock, RefreshCw, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui/primitives";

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

export default function AiSuggestPage() {
  const [servings, setServings] = useState("3");
  const [maxPrepMinutes, setMaxPrepMinutes] = useState("40");
  const [cuisinePreference, setCuisinePreference] = useState("Việt Nam");
  const [extraAllergies, setExtraAllergies] = useState("");
  const [prioritizeExpiring, setPrioritizeExpiring] = useState(true);

  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<VerifiedSuggestion[]>([]);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  async function fetchSuggestions(forceRefresh = false) {
    setLoading(true);
    setActionMsg(null);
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
        setSuggestions(json.data.suggestions);
      } else {
        setActionMsg(json?.error?.message ?? "Không thể lấy gợi ý món ăn.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function addMissingToShopping(s: VerifiedSuggestion) {
    if (s.missingIngredients.length === 0) {
      setActionMsg(`Món "${s.title}" đã đủ nguyên liệu trong tủ lạnh!`);
      return;
    }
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
      setActionMsg("Không thể tạo danh sách mua sắm.");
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
    setActionMsg(
      `Đã tạo danh sách mua sắm với ${s.missingIngredients.length} nguyên liệu thiếu cho "${s.title}".`
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Gợi ý món ăn thông minh (AI)</h1>
        <p className="text-sm text-muted-foreground">
          Kết hợp Gemini AI với hậu xử lý đối chiếu tủ lạnh thực tế, lọc dị ứng cứng và Rule-based Fallback.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tùy chỉnh ràng buộc</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Khẩu phần</label>
              <Input
                type="number"
                min={1}
                max={20}
                value={servings}
                onChange={(e) => setServings(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Thời gian tối đa (phút)</label>
              <Input
                type="number"
                min={10}
                max={180}
                value={maxPrepMinutes}
                onChange={(e) => setMaxPrepMinutes(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Khẩu vị ưu tiên</label>
              <Input
                value={cuisinePreference}
                onChange={(e) => setCuisinePreference(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Dị ứng thêm (phẩy để tách)</label>
              <Input
                placeholder="tôm, sữa, đậu phộng..."
                value={extraAllergies}
                onChange={(e) => setExtraAllergies(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={prioritizeExpiring}
                onChange={(e) => setPrioritizeExpiring(e.target.checked)}
                className="accent-green-700 h-4 w-4"
              />
              Ưu tiên tận dụng thực phẩm sắp hết hạn (≤ 3 ngày)
            </label>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={loading}
                onClick={() => fetchSuggestions(true)}
              >
                <RefreshCw className="h-4 w-4" />
                Gợi ý mới (bỏ cache)
              </Button>
              <Button disabled={loading} onClick={() => fetchSuggestions(false)}>
                <Sparkles className="h-4 w-4" />
                {loading ? "Đang phân tích tủ lạnh..." : "Gợi ý món ăn"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {notice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}

      {source && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Nguồn gợi ý:</span>
          <Badge variant={source === "gemini" ? "success" : source === "cache" ? "default" : "warning"}>
            {source === "gemini"
              ? "Gemini AI"
              : source === "cache"
                ? "Cache"
                : "Rule-based Fallback"}
          </Badge>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {suggestions.map((s) => (
          <Card key={s.title} className="flex flex-col">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle>{s.title}</CardTitle>
                <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> {s.prepMinutes}p
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> {s.servings}
                  </span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{s.description}</p>
            </CardHeader>
            <CardContent className="space-y-3 flex-1 flex flex-col">
              {s.usesExpiringItems.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {s.usesExpiringItems.map((name) => (
                    <Badge key={name} variant="warning">
                      Ưu tiên sắp hết hạn: {name}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="text-xs space-y-1">
                <p className="font-semibold text-emerald-800">Đang có trong tủ lạnh:</p>
                {s.availableIngredients.length === 0 ? (
                  <p className="text-muted-foreground">Không có</p>
                ) : (
                  <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                    {s.availableIngredients.map((a) => (
                      <li key={a.name}>
                        {a.name} (cần {a.required}, có {a.inFridge})
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="text-xs space-y-1">
                <p className="font-semibold text-amber-800">Cần bổ sung:</p>
                {s.missingIngredients.length === 0 ? (
                  <p className="text-emerald-700">Đủ toàn bộ nguyên liệu!</p>
                ) : (
                  <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                    {s.missingIngredients.map((m) => (
                      <li key={m.name}>
                        {m.name} ({m.quantity} {m.unitCode})
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="text-xs space-y-1">
                <p className="font-semibold">Cách làm:</p>
                <ol className="list-decimal pl-4 space-y-0.5 text-muted-foreground">
                  {s.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>

              <div className="pt-2 mt-auto">
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => addMissingToShopping(s)}
                >
                  Thêm nguyên liệu thiếu vào danh sách mua
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {disclaimer && (
        <p className="text-xs text-muted-foreground text-center">{disclaimer}</p>
      )}
    </div>
  );
}
