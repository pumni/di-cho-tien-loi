"use client";

import { ChefHat, Clock, Flame, Heart, Pencil, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { RecipeItem } from "./types";

interface RecipeCardProps {
  recipe: RecipeItem;
  canManage: boolean;
  onToggleFavorite: (id: string) => void;
  onViewDetail: (recipe: RecipeItem) => void;
  onEdit: (recipe: RecipeItem) => void;
  onDelete: (recipe: RecipeItem) => void;
}

export function RecipeCard({
  recipe: r,
  canManage,
  onToggleFavorite,
  onViewDetail,
  onEdit,
  onDelete,
}: RecipeCardProps) {
  const matchPct = Math.round(r.matchRatio * 100);

  return (
    <Card className="flex flex-col transition-shadow hover:shadow-elevated">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <CardTitle className="text-base leading-snug">{r.title}</CardTitle>
              {r.isPopular && (
                <Badge variant="warm" className="gap-0.5 text-[10px]">
                  <Flame className="size-2.5" />
                  Phổ biến
                </Badge>
              )}
              {!r.isApproved && (
                <Badge variant="warning" className="text-[10px]">
                  Chờ duyệt
                </Badge>
              )}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={r.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
            onClick={() => onToggleFavorite(r.id)}
            className="shrink-0"
          >
            <Heart
              className={`size-4 ${r.isFavorite ? "fill-warm text-warm" : "text-muted-foreground"}`}
            />
          </Button>
        </div>
        <CardDescription className="line-clamp-2 min-h-[2.6em]">{r.description}</CardDescription>
        {r.allergenTags?.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {r.allergenTags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="warning" className="px-2 py-0 text-[10px]">
                Dị ứng: {tag}
              </Badge>
            ))}
            {r.allergenTags.length > 3 && (
              <Badge variant="muted" className="px-1.5 py-0 text-[10px]">
                +{r.allergenTags.length - 3}
              </Badge>
            )}
          </div>
        )}
      </CardHeader>

      <CardContent className="mt-auto space-y-3">
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-medium text-foreground">
              Khớp tủ lạnh: {r.matchedCount}/{r.ingredients.length}
            </span>
            <span
              className={
                r.matchRatio >= 0.7 ? "font-semibold text-success" : "text-muted-foreground"
              }
            >
              {matchPct}%
            </span>
          </div>
          <Progress
            value={matchPct}
            size="sm"
            variant={r.matchRatio >= 0.7 ? "success" : r.matchRatio >= 0.35 ? "warm" : "default"}
            aria-label={`Độ khớp tủ lạnh của ${r.title}`}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" /> {r.prepMinutes}p
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" /> {r.servings} người
          </span>
          <span>{r.cookCount} lượt nấu</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" className="flex-1" onClick={() => onViewDetail(r)}>
            <ChefHat className="size-3.5" />
            Xem chi tiết
          </Button>
          {canManage && (
            <>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={`Sửa ${r.title}`}
                title="Sửa công thức"
                onClick={() => onEdit(r)}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={`Xóa ${r.title}`}
                title="Xóa công thức"
                onClick={() => onDelete(r)}
                className="hover:border-destructive/30 hover:bg-destructive-subtle hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
