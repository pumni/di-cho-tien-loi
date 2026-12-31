import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getSessionUser } from "@/lib/auth";
import { queryKeys } from "@/lib/query-keys";
import { fridgeService } from "@/modules/fridge/service";
import { shoppingService } from "@/modules/shopping/service";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const cookieStore = await cookies();
  const sidebarCookie = cookieStore.get("sidebar_state");
  const defaultSidebarOpen = sidebarCookie?.value !== "collapsed";

  let expiringCount = 0;
  let unpurchasedCount = 0;

  if (user.householdId) {
    try {
      [expiringCount, unpurchasedCount] = await Promise.all([
        fridgeService.countExpiring(user.householdId),
        shoppingService.countUnpurchased(user.householdId, user.userId),
      ]);
    } catch {
      // Không chặn render shell nếu tạm thời lỗi đọc số lượng badge
    }
  }

  // Seed sẵn session + badge vào React Query để client không phải gọi thêm /api/auth/me
  // hoặc /api/nav-badges ngay khi vừa vào ứng dụng.
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.me(), {
    userId: user.userId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    householdId: user.householdId,
    householdRole: user.householdRole,
  });
  queryClient.setQueryData(queryKeys.navBadges(), { expiringCount, unpurchasedCount });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AppShell
        user={{
          fullName: user.fullName,
          email: user.email,
          role: user.role,
        }}
        defaultSidebarOpen={defaultSidebarOpen}
        badges={{
          expiringCount,
          unpurchasedCount,
        }}
      >
        {children}
      </AppShell>
    </HydrationBoundary>
  );
}
