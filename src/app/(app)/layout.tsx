import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getSessionUser } from "@/lib/auth";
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
      const [fridge, lists] = await Promise.all([
        fridgeService.listActive(user.householdId),
        shoppingService.listByHousehold(user.householdId, user.userId),
      ]);
      expiringCount = fridge.filter(
        (item) => item.expiryState === "expiring" || item.expiryState === "expired"
      ).length;
      unpurchasedCount = lists.reduce(
        (sum, list) => sum + Math.max(0, list.totalItems - list.purchasedCount),
        0
      );
    } catch {
      // Không chặn render shell nếu tạm thời lỗi đọc số lượng badge
    }
  }

  return (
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
  );
}
