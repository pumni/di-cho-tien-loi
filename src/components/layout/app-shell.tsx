"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Home,
  LayoutGrid,
  LogOut,
  Refrigerator,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { NotificationBell } from "@/components/layout/notification-bell";

interface NavUser {
  fullName: string;
  email: string;
  role: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: "ai";
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    label: "Hằng ngày",
    items: [
      { href: "/dashboard", label: "Tổng quan", icon: Home },
      { href: "/shopping", label: "Mua sắm", icon: ShoppingCart },
      { href: "/fridge", label: "Tủ lạnh", icon: Refrigerator },
    ],
  },
  {
    label: "Bữa ăn",
    items: [
      { href: "/meal-plan", label: "Thực đơn", icon: CalendarDays },
      { href: "/recipes", label: "Công thức", icon: BookOpen },
      { href: "/ai-suggest", label: "Gợi ý AI", icon: Sparkles },
    ],
  },
  {
    label: "Gia đình",
    items: [
      { href: "/reports", label: "Báo cáo", icon: BarChart3 },
      { href: "/family", label: "Gia đình", icon: Users },
      { href: "/settings", label: "Cài đặt", icon: Settings },
    ],
  },
];

const mobilePrimaryNav: NavItem[] = [
  { href: "/dashboard", label: "Tổng quan", icon: Home },
  { href: "/shopping", label: "Mua sắm", icon: ShoppingCart },
  { href: "/fridge", label: "Tủ lạnh", icon: Refrigerator },
  { href: "/meal-plan", label: "Thực đơn", icon: CalendarDays },
];

const mobileSecondaryNav: NavItem[] = [
  { href: "/recipes", label: "Công thức", icon: BookOpen },
  { href: "/reports", label: "Báo cáo", icon: BarChart3 },
  { href: "/family", label: "Gia đình", icon: Users },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

const roleLabelMap: Record<string, string> = {
  owner: "Chủ hộ",
  member: "Thành viên",
  admin: "Quản trị viên",
};

function isRouteActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getCurrentRouteMeta(pathname: string) {
  for (const group of navGroups) {
    const found = group.items.find((item) => isRouteActive(pathname, item.href));
    if (found) return { group: group.label, title: found.label };
  }
  if (isRouteActive(pathname, "/admin")) {
    return { group: "Hệ thống", title: "Quản trị" };
  }
  return { group: "Không gian gia đình", title: "Đi Chợ Tiện Lợi" };
}

export function AppShell({
  user,
  children,
}: {
  user: NavUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  const routeMeta = getCurrentRouteMeta(pathname);
  const roleLabel = roleLabelMap[user.role] ?? user.role;
  const isMoreRouteActive =
    isRouteActive(pathname, "/ai-suggest") ||
    isRouteActive(pathname, "/admin") ||
    mobileSecondaryNav.some((item) => isRouteActive(pathname, item.href));

  async function handleLogout() {
    setMoreOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-border-subtle bg-surface-sidebar">
        <div className="flex items-center px-4 h-16 border-b border-border-subtle shrink-0">
          <Link
            href="/dashboard"
            className="rounded-xl p-1 -ml-1 transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/35 outline-none"
          >
            <BrandLogo subtitle="Bếp thông minh & AI" />
          </Link>
        </div>

        <nav
          aria-label="Điều hướng chính"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                {group.label}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href);
                const isAi = item.accent === "ai";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                      active
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4.5 w-4.5 shrink-0",
                        active && "text-primary"
                      )}
                    />
                    <span className="truncate flex-1">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}

          {user.role === "admin" && (
            <div className="space-y-1 pt-2 border-t border-border-subtle">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                Hệ thống
              </p>
              <Link
                href="/admin"
                aria-current={isRouteActive(pathname, "/admin") ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150",
                  isRouteActive(pathname, "/admin")
                    ? "bg-secondary text-secondary-foreground shadow-soft ring-1 ring-primary/10"
                    : "text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                )}
              >
                <Shield
                  className={cn(
                    "h-4.5 w-4.5 shrink-0",
                    isRouteActive(pathname, "/admin") && "text-primary"
                  )}
                />
                <span>Quản trị</span>
              </Link>
            </div>
          )}
        </nav>

        {/* User footer card */}
        <div className="p-3 border-t border-border-subtle shrink-0">
          <div className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-card p-2.5 shadow-soft">
            <Avatar
              name={user.fullName}
              size="md"
              tone={user.role === "admin" ? "warm" : "primary"}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground leading-tight truncate">
                {user.fullName}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {roleLabel}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="text-muted-foreground hover:text-destructive hover:bg-destructive-subtle"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-0">
        {/* Desktop Topbar */}
        <header className="hidden md:flex sticky top-0 z-30 h-16 items-center justify-between gap-4 border-b border-border bg-card px-6">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-muted-foreground">
              {routeMeta.group}
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
            <span
              className="text-sm font-semibold text-foreground truncate"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              {routeMeta.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell compact />
          </div>
        </header>

        {/* Mobile Header */}
        <header className="md:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 border-b border-border bg-card">
          <Link href="/dashboard" className="min-w-0">
            <BrandLogo size="sm" subtitle="" />
          </Link>
          <div className="flex items-center gap-1.5">
            <NotificationBell compact />
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Mở menu tài khoản và chức năng khác"
              className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/35 cursor-pointer"
            >
              <Avatar
                name={user.fullName}
                size="sm"
                tone={user.role === "admin" ? "warm" : "primary"}
              />
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 md:px-6 md:py-7 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-border bg-card pb-safe"
      >
        {mobilePrimaryNav.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-1 pt-2 pb-1 text-[11px] transition-colors",
                active
                  ? "text-primary font-semibold"
                  : "text-muted-foreground font-medium"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                  active && "bg-secondary"
                )}
              >
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          className={cn(
            "flex flex-col items-center justify-center gap-1 pt-2 pb-1 text-[11px] transition-colors cursor-pointer",
            isMoreRouteActive || moreOpen
              ? "text-primary font-semibold"
              : "text-muted-foreground font-medium"
          )}
        >
          <span
            className={cn(
              "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
              (isMoreRouteActive || moreOpen) && "bg-secondary"
            )}
          >
            <LayoutGrid className="h-4.5 w-4.5" />
          </span>
          <span>Thêm</span>
        </button>
      </nav>

      {/* Mobile "Thêm" Bottom Sheet */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Tất cả chức năng</SheetTitle>
            <SheetDescription>
              Truy cập nhanh công thức, gợi ý AI, báo cáo và quản lý gia đình.
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="space-y-4 pb-safe">
            {/* User card */}
            <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-surface-sunken/70 p-3">
              <Avatar
                name={user.fullName}
                size="lg"
                tone={user.role === "admin" ? "warm" : "primary"}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground truncate">
                  {user.fullName}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {user.email}
                </p>
              </div>
              <Badge variant={user.role === "admin" ? "warm" : "default"}>
                {roleLabel}
              </Badge>
            </div>

            {/* Secondary routes grid */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { href: "/ai-suggest", label: "Gợi ý AI", icon: Sparkles },
                ...mobileSecondaryNav,
              ].map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition-colors",
                      active
                        ? "border-primary/25 bg-secondary text-secondary-foreground"
                        : "border-border bg-card text-foreground hover:bg-surface-sunken"
                    )}
                  >
                    <Icon className={cn("h-4.5 w-4.5 shrink-0", active && "text-primary")} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}

              {user.role === "admin" && (
                <Link
                  href="/admin"
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition-colors",
                    isRouteActive(pathname, "/admin")
                      ? "border-primary/25 bg-secondary text-secondary-foreground"
                      : "border-border bg-card text-foreground hover:bg-surface-sunken"
                  )}
                >
                  <Shield className="h-4.5 w-4.5 shrink-0 text-muted-foreground" />
                  <span>Quản trị</span>
                </Link>
              )}
            </div>

            <Button
              variant="outline"
              className="w-full justify-center text-destructive border-destructive/25 hover:bg-destructive-subtle"
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </Button>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </div>
  );
}
