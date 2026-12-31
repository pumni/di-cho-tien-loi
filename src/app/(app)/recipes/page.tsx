import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { catalogService } from "@/modules/catalog/service";
import { recipeService } from "@/modules/recipes/service";
import RecipesClient from "./recipes-client";

type RecipesSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function RecipesPage({ searchParams }: { searchParams: RecipesSearchParams }) {
  const auth = await requireAuth();
  const params = await searchParams;
  const rawQ = typeof params.q === "string" ? params.q : "";
  const q = rawQ.trim();
  const filters: Record<string, string> = {};
  if (q) filters.q = q;

  const queryClient = await createServerQueryClient([
    {
      queryKey: queryKeys.catalog(),
      queryFn: () => catalogService.getCatalog(),
    },
    {
      queryKey: queryKeys.recipes.list(filters),
      queryFn: () => recipeService.listForUser(auth, { q: q || undefined }),
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RecipesClient />
    </HydrationBoundary>
  );
}
