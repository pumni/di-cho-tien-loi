"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui/primitives";

export default function SettingsPage() {
  const [favoriteCuisines, setFavoriteCuisines] = useState("Việt Nam");
  const [allergies, setAllergies] = useState("");
  const [dietType, setDietType] = useState("balanced");
  const [defaultServings, setDefaultServings] = useState("2");
  const [msg, setMsg] = useState<string | null>(null);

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
      .catch(() => {});
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/profile/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        favoriteCuisines: favoriteCuisines
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        allergies: allergies
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        dietType,
        defaultServings: Number(defaultServings),
      }),
    });
    if (res.ok) {
      setMsg("Đã lưu hồ sơ khẩu vị & dị ứng thành công.");
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cài đặt hồ sơ ăn uống</h1>
        <p className="text-sm text-muted-foreground">
          Dữ liệu này được dùng làm ràng buộc khi gợi ý món ăn AI (dị ứng là bộ lọc cứng).
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Khẩu vị & Dị ứng</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Ẩm thực / khẩu vị yêu thích</label>
              <Input
                value={favoriteCuisines}
                onChange={(e) => setFavoriteCuisines(e.target.value)}
                placeholder="Việt Nam, Nhật Bản, ít cay..."
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">
                Dị ứng thực phẩm (cách nhau bởi dấu phẩy)
              </label>
              <Input
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="đậu phộng, tôm, sữa..."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Chế độ ăn</label>
                <Input
                  value={dietType}
                  onChange={(e) => setDietType(e.target.value)}
                  placeholder="balanced"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Số khẩu phần mặc định</label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={defaultServings}
                  onChange={(e) => setDefaultServings(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit">Lưu cài đặt</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
