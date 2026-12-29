"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, Heart, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui/primitives";
import { formatQuantity } from "@/lib/utils";

interface RecipeItem {
  id: string;
  title: string;
  description: string;
  instructions: string;
  prepMinutes: number;
  servings: number;
  cookCount: number;
  isFavorite: boolean;
  matchedCount: number;
  matchRatio: number;
  ingredients: Array<{
    displayName: string;
    quantity: string;
    unitLabel: string;
  }>;
}

export default function RecipesPage() {
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [q, setQ] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (favoritesOnly) params.set("favoritesOnly", "true");
    const res = await fetch(`/api/recipes?${params.toString()}`);
    if (!res.ok) return;
    const json = await res.json();
    setRecipes(json.data);
  }, [q, favoritesOnly]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleFavorite(id: string) {
    const res = await fetch(`/api/recipes/${id}/favorite`, { method: "POST" });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Kho công thức nấu ăn</h1>
        <p className="text-sm text-muted-foreground">
          Tìm món theo nguyên liệu sẵn có trong tủ lạnh, lưu công thức yêu thích và xem món phổ biến.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            className="pl-9"
            placeholder="Tìm theo tên món hoặc nguyên liệu..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Button
          variant={favoritesOnly ? "default" : "outline"}
          onClick={() => setFavoritesOnly((v) => !v)}
        >
          <Heart className={`h-4 w-4 ${favoritesOnly ? "fill-current" : ""}`} />
          Yêu thích
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recipes.map((r) => (
          <Card key={r.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle>{r.title}</CardTitle>
                  <p className="text-xs text-muted-foreground mt-1">{r.description}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => toggleFavorite(r.id)}
                >
                  <Heart
                    className={`h-4 w-4 ${
                      r.isFavorite ? "fill-red-500 text-red-500" : "text-muted-foreground"
                    }`}
                  />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Badge variant={r.matchRatio >= 0.7 ? "success" : "default"}>
                  Khớp tủ lạnh: {r.matchedCount}/{r.ingredients.length}
                </Badge>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" /> {r.prepMinutes}p
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Users className="h-3.5 w-3.5" /> {r.servings}
                </span>
                <span className="text-xs text-muted-foreground">
                  {r.cookCount} lượt nấu
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div>
                <p className="font-semibold mb-1">Nguyên liệu:</p>
                <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                  {r.ingredients.map((i, idx) => (
                    <li key={idx}>
                      {i.displayName}: {formatQuantity(i.quantity)} {i.unitLabel}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold mb-1">Hướng dẫn:</p>
                <p className="text-muted-foreground whitespace-pre-line leading-relaxed">
                  {r.instructions}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
