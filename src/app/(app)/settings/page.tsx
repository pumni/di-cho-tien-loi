"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  PageHeader,
  Select,
  Skeleton,
  toast,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const ALLERGY_PRESETS = [
  "tôm",
  "cua",
  "hải sản",
  "đậu phộng",
  "sữa",
  "trứng",
  "gluten",
  "đậu nành",
];

const CUISINE_PRESETS = [
  "Việt Nam",
  "Nhật Bản",
  "Hàn Quốc",
  "Thái Lan",
  "Âu",
  "Chay",
];

const DIET_OPTIONS = [
  { value: "balanced", label: "Cân bằng (Mặc định)" },
  { value: "eat-clean", label: "Eat Clean" },
  { value: "vegetarian", label: "Ăn chay" },
  { value: "low-carb", label: "Ít tinh bột (Low-carb)" },
  { value: "high-protein", label: "Giàu đạm" },
];

function parseList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function toggleListToken(raw: string, token: string): string {
  const tokens = parseList(raw);
  const exists = tokens.some((t) => t.toLowerCase() === token.toLowerCase());
  const next = exists
    ? tokens.filter((t) => t.toLowerCase() !== token.toLowerCase())
    : [...tokens, token];
  return next.join(", ");
}

export default function SettingsPage() {
  const [favoriteCuisines, setFavoriteCuisines] = useState("Việt Nam");
  const [allergies, setAllergies] = useState("");
  const [dietType, setDietType] = useState("balanced");
  const [defaultServings, setDefaultServings] = useState("2");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/profile/preferences")
      .then((r) => r.json())
      .then((j) => {
        if (!j.data) return;
        setFavoriteCuisines((j.data.favoriteCuisines ?? []).join(", "));
        setAllergies((j.data.allergies ?? []).join(", "));
        setDietType(j.data.dietType ?? "balanced");
        setDefaultServings(String(j.data.defaultServings ?? 2));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/profile/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          favoriteCuisines: parseList(favoriteCuisines),
          allergies: parseList(allergies),
          dietType,
          defaultServings: Number(defaultServings),
        }),
      });
      if (res.ok) {
        toast.success("Đã lưu hồ sơ khẩu vị & dị ứng thành công.");
      } else {
        const json = await res.json();
        toast.error(json?.error?.message ?? "Không thể lưu cài đặt.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ.");
    } finally {
      setSaving(false);
    }
  }

  const allergyTokens = parseList(allergies).map((s) => s.toLowerCase());
  const cuisineTokens = parseList(favoriteCuisines).map((s) => s.toLowerCase());

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="Cài đặt hồ sơ ăn uống"
        description="Thông tin này được dùng làm ràng buộc khi AI gợi ý món ăn — dị ứng luôn là bộ lọc cứng không thể bỏ qua."
      />

      <Card>
        <CardHeader>
          <CardTitle>Khẩu vị & Dị ứng</CardTitle>
          <CardDescription>
            Tùy chỉnh phong cách nấu ăn, chế độ dinh dưỡng và khẩu phần mặc định.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ) : (
            <form onSubmit={save} className="space-y-5">
              {/* Favorite Cuisines */}
              <div className="space-y-2">
                <Label htmlFor="settings-cuisines">
                  Ẩm thực / khẩu vị yêu thích
                </Label>
                <Input
                  id="settings-cuisines"
                  value={favoriteCuisines}
                  onChange={(e) => setFavoriteCuisines(e.target.value)}
                  placeholder="Việt Nam, Nhật Bản, ít cay..."
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {CUISINE_PRESETS.map((preset) => {
                    const active = cuisineTokens.includes(preset.toLowerCase());
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setFavoriteCuisines((prev) =>
                            toggleListToken(prev, preset)
                          )
                        }
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "border-primary/30 bg-secondary text-secondary-foreground"
                            : "border-border-subtle bg-surface-sunken/70 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Allergies */}
              <div className="space-y-2">
                <Label htmlFor="settings-allergies">
                  Dị ứng thực phẩm (cách nhau bởi dấu phẩy)
                </Label>
                <Input
                  id="settings-allergies"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="đậu phộng, tôm, sữa..."
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {ALLERGY_PRESETS.map((preset) => {
                    const active = allergyTokens.includes(preset.toLowerCase());
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setAllergies((prev) => toggleListToken(prev, preset))
                        }
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer",
                          active
                            ? "border-destructive/30 bg-destructive-subtle text-destructive"
                            : "border-border-subtle bg-surface-sunken/70 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Diet & Servings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-diet">Chế độ ăn</Label>
                  <Select
                    id="settings-diet"
                    value={dietType}
                    onChange={(e) => setDietType(e.target.value)}
                  >
                    {!DIET_OPTIONS.some((o) => o.value === dietType) && (
                      <option value={dietType}>{dietType}</option>
                    )}
                    {DIET_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="settings-servings">
                    Số khẩu phần mặc định
                  </Label>
                  <Input
                    id="settings-servings"
                    type="number"
                    min={1}
                    max={20}
                    value={defaultServings}
                    onChange={(e) => setDefaultServings(e.target.value)}
                  />
                </div>
              </div>

              <div className="pt-1">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? "Đang lưu..." : "Lưu cài đặt"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
