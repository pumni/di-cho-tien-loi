"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Home,
  LogOut,
  Refrigerator,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/layout/notification-bell";

interface NavUser {
  fullName: string;
  email: string;
  role: string;
}

const navItems = [
  { href: "/dashboard", label: "Tổng quan", icon: Home },
  { href: "/shopping", label: "Mua sắm", icon: ShoppingCart },
  { href: "/fridge", label: "Tủ lạnh", icon: Refrigerator },
  { href: "/recipes", label: "Công thức", icon: BookOpen },
  { href: "/meal-plan", label: "Thực đơn", icon: CalendarDays },
  { href: "/ai-suggest", label: "Gợi ý AI", icon: Sparkles },
  { href: "/reports", label: "Báo cáo", icon: BarChart3 },
  { href: "/family", label: "Gia đình", icon: Users },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function AppShell({
  user,
  children,
}: {
  user: NavUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-border bg-card">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-border">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShoppingCart className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground leading-none">
              Đi Chợ Tiện Lợi
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Smart Grocery & AI
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}

          {user.role === "admin" && (
            <Link
              href="/admin"
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors mt-3 border-t border-border pt-3",
                pathname.startsWith("/admin")
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Shield className="h-4 w-4 shrink-0" />
              Quản trị
            </Link>
          )}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <NotificationBell />
          <div className="px-2 pt-1">
            <p className="text-sm font-medium truncate">{user.fullName}</p>
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen pb-16 md:pb-0">
        <header className="md:hidden sticky top-0 z-20 flex items-center justify-between h-14 px-4 border-b border-border bg-card">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-primary" />
            <span className="font-semibold text-sm">Đi Chợ Tiện Lợi</span>
          </div>
          <div className="flex items-center gap-1">
            <NotificationBell compact />
            <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Đăng xuất">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 grid grid-cols-5 border-t border-border bg-card h-16">
        {[
          { href: "/dashboard", label: "Tổng quan", icon: Home },
          { href: "/shopping", label: "Mua sắm", icon: ShoppingCart },
          { href: "/fridge", label: "Tủ lạnh", icon: Refrigerator },
          { href: "/meal-plan", label: "Thực đơn", icon: CalendarDays },
          { href: "/ai-suggest", label: "Gợi ý AI", icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[11px]",
                active ? "text-primary font-medium" : "text-muted-foreground"
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
