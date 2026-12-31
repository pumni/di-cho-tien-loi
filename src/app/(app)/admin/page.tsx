import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireAuth } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { createServerQueryClient } from "@/lib/server-query";
import { adminService } from "@/modules/admin/service";
import { recipeService } from "@/modules/recipes/service";
import AdminClient from "./admin-client";

export default async function AdminPage() {
  const auth = await requireAuth();

  const entries =
    auth.role === "admin"
      ? [
          {
            queryKey: queryKeys.admin.metrics(),
            queryFn: () => adminService.getMetrics(),
          },
          {
            queryKey: queryKeys.admin.users(),
            queryFn: () => adminService.listUsers(),
          },
          {
            queryKey: queryKeys.admin.categories(),
            queryFn: () => adminService.listCategories(),
          },
          {
            queryKey: queryKeys.admin.units(),
            queryFn: () => adminService.listUnits(),
          },
          {
            queryKey: queryKeys.admin.ingredients(),
            queryFn: () => adminService.listIngredients(),
          },
          {
            queryKey: queryKeys.recipes.list({ includeUnapproved: "true" }),
            queryFn: () => recipeService.listForUser(auth, {}),
          },
        ]
      : [];

  const queryClient = await createServerQueryClient(entries);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminClient />
    </HydrationBoundary>
  );
}
