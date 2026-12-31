"use client";

import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Home,
  LayoutGrid,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Refrigerator,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/brand/logo";
import { CommandPalette } from "@/components/layout/command-palette";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useNavBadgesQuery } from "@/hooks/queries/use-shared";
import { cn } from "@/lib/utils";

interface NavUser {
  fullName: string;
  email: string;
  role: string;
}

interface NavBadges {
  expiringCount?: number;
  unpurchasedCount?: number;
}

interface NavItem {
  href: Route;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: "expiringCount" | "unpurchasedCount";
  badgeTone?: "warning" | "primary";
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const SIDEBAR_COOKIE_NAME = "sidebar_state";
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const navGroups: NavGroup[] = [
  {
    label: "Hằng ngày",
    items: [
      { href: "/dashboard", label: "Tổng quan", icon: Home },
      {
        href: "/shopping",
        label: "Mua sắm",
        icon: ShoppingCart,
        badgeKey: "unpurchasedCount",
        badgeTone: "primary",
      },
      {
        href: "/fridge",
        label: "Tủ lạnh",
        icon: Refrigerator,
        badgeKey: "expiringCount",
        badgeTone: "warning",
      },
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
  {
    href: "/shopping",
    label: "Mua sắm",
    icon: ShoppingCart,
    badgeKey: "unpurchasedCount",
    badgeTone: "primary",
  },
  {
    href: "/fridge",
    label: "Tủ lạnh",
    icon: Refrigerator,
    badgeKey: "expiringCount",
    badgeTone: "warning",
  },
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

function writeSidebarCookie(open: boolean) {
  if (typeof window === "undefined") return;
  const value = open ? "expanded" : "collapsed";
  if ("cookieStore" in window && window.cookieStore) {
    void window.cookieStore.set({
      name: SIDEBAR_COOKIE_NAME,
      value,
      expires: Date.now() + SIDEBAR_COOKIE_MAX_AGE * 1000,
      path: "/",
      sameSite: "lax",
    });
    return;
  }
  // biome-ignore lint/suspicious/noDocumentCookie: Fallback khi trình duyệt không hỗ trợ Cookie Store API
  document.cookie = `${SIDEBAR_COOKIE_NAME}=${value}; Path=/; Max-Age=${SIDEBAR_COOKIE_MAX_AGE}; SameSite=Lax`;
}

function isEditableElement(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function SidebarNavLink({
  item,
  active,
  collapsed,
  count,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  count: number;
}) {
  const Icon = item.icon;
  const isWarning = item.badgeTone === "warning";
  const [prefetchFull, setPrefetchFull] = useState(false);
  const armFullPrefetch = () => setPrefetchFull(true);
  const prefetch = prefetchFull ? true : "auto";

  const linkClass = cn(
    "relative flex items-center rounded-lg text-sm font-medium transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
    collapsed ? "mx-auto size-10 justify-center px-0" : "gap-2.5 px-2.5 py-2",
    active
      ? "bg-secondary text-secondary-foreground"
      : "text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
  );

  const badgeLabel = count > 0 ? (isWarning ? `${count} sắp hết hạn` : `${count} cần mua`) : null;

  const content = (
    <>
      <Icon className={cn("size-4.5 shrink-0", active && "text-primary")} />
      {collapsed ? (
        <>
          <span className="sr-only">{item.label}</span>
          {count > 0 && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-surface-sidebar",
                isWarning ? "bg-warning" : "bg-primary"
              )}
            />
          )}
        </>
      ) : (
        <>
          <span className="flex-1 truncate">{item.label}</span>
          {count > 0 && (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-semibold tabular-nums",
                  isWarning
                    ? "bg-warning-subtle text-warning"
                    : active
                      ? "bg-primary/15 text-primary"
                      : "bg-surface-sunken text-muted-foreground"
                )}
              >
                {count > 99 ? "99+" : count}
              </span>
              {badgeLabel && <span className="sr-only"> ({badgeLabel})</span>}
            </>
          )}
        </>
      )}
    </>
  );

  if (!collapsed) {
    return (
      <Link
        href={item.href}
        prefetch={prefetch}
        onPointerEnter={armFullPrefetch}
        onPointerDown={armFullPrefetch}
        onFocus={armFullPrefetch}
        aria-current={active ? "page" : undefined}
        className={linkClass}
      >
        {content}
      </Link>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href={item.href}
            prefetch={prefetch}
            onPointerEnter={armFullPrefetch}
            onPointerDown={armFullPrefetch}
            onFocus={armFullPrefetch}
            aria-label={badgeLabel ? `${item.label} (${badgeLabel})` : item.label}
            aria-current={active ? "page" : undefined}
            className={linkClass}
          />
        }
      >
        {content}
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        <span className="flex items-center gap-2">
          <span>{item.label}</span>
          {count > 0 && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums",
                isWarning
                  ? "bg-warning text-warning-foreground"
                  : "bg-background/20 text-background"
              )}
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

export function AppShell({
  user,
  defaultSidebarOpen = true,
  badges,
  children,
}: {
  user: NavUser;
  defaultSidebarOpen?: boolean;
  badges?: NavBadges;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(defaultSidebarOpen);
  const [shortcutHint, setShortcutHint] = useState("Ctrl+B");
  const userToggledRef = useRef(false);

  const collapsed = !sidebarOpen;
  const routeMeta = getCurrentRouteMeta(pathname);
  const roleLabel = roleLabelMap[user.role] ?? user.role;
  const navBadgesQuery = useNavBadgesQuery();
  const expiringCount = navBadgesQuery.data?.expiringCount ?? badges?.expiringCount ?? 0;
  const unpurchasedCount = navBadgesQuery.data?.unpurchasedCount ?? badges?.unpurchasedCount ?? 0;

  const isMoreRouteActive =
    isRouteActive(pathname, "/ai-suggest") ||
    isRouteActive(pathname, "/admin") ||
    mobileSecondaryNav.some((item) => isRouteActive(pathname, item.href));

  const getBadgeCount = (item: NavItem) => {
    if (item.badgeKey === "expiringCount") return expiringCount;
    if (item.badgeKey === "unpurchasedCount") return unpurchasedCount;
    return 0;
  };

  const toggleSidebar = useCallback(() => {
    userToggledRef.current = true;
    setSidebarOpen((prev) => {
      const next = !prev;
      writeSidebarCookie(next);
      return next;
    });
  }, []);

  // Detect macOS shortcut label and default tablet viewport (768–1023px) to icon rail
  useEffect(() => {
    if (typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      setShortcutHint("⌘B");
    }
    const mq = window.matchMedia("(min-width: 768px) and (max-width: 1023px)");
    if (mq.matches && !userToggledRef.current) {
      setSidebarOpen(false);
    }
    const onChange = (event: MediaQueryListEvent) => {
      if (userToggledRef.current) return;
      if (event.matches) setSidebarOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Global keyboard shortcut: Ctrl+B / Cmd+B
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "b"
      ) {
        if (isEditableElement(event.target)) return;
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

  async function handleLogout() {
    setMoreOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const adminNavItem: NavItem = { href: "/admin", label: "Quản trị", icon: Shield };

  return (
    <TooltipProvider delay={180}>
      <div className="flex min-h-screen flex-col bg-background md:flex-row">
        {/* Desktop Sidebar (Collapsible Icon Rail: 240px <-> 64px) */}
        <aside
          id="app-sidebar"
          data-state={sidebarOpen ? "expanded" : "collapsed"}
          className={cn(
            "hidden border-r border-border-subtle bg-surface-sidebar transition-[width] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none md:fixed md:inset-y-0 md:z-20 md:flex md:flex-col",
            collapsed ? "md:w-16" : "md:w-60"
          )}
        >
          {/* Brand Header + Collapse Toggle inside Sidebar (borderless modern chrome) */}
          <div
            className={cn(
              "flex shrink-0",
              collapsed
                ? "flex-col items-center gap-2 px-2 pt-3.5 pb-2"
                : "h-15 items-center justify-between gap-2 px-3.5"
            )}
          >
            {collapsed ? (
              <>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Link
                        href="/dashboard"
                        prefetch={true}
                        aria-label="Đi Chợ Tiện Lợi — Tổng quan"
                        className="inline-flex items-center justify-center rounded-xl p-1 transition-opacity outline-none hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/35"
                      />
                    }
                  >
                    <BrandLogo compact size="sm" />
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10}>
                    Đi Chợ Tiện Lợi
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={toggleSidebar}
                        aria-expanded={sidebarOpen}
                        aria-controls="app-sidebar"
                        aria-label="Mở rộng thanh điều hướng"
                        className="text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                      />
                    }
                  >
                    <PanelLeftOpen className="size-4" />
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10}>
                    <span className="flex items-center gap-2">
                      <span>Mở rộng menu</span>
                      <kbd className="rounded bg-background/20 px-1 py-0.5 font-sans text-[10px] leading-none font-semibold">
                        {shortcutHint}
                      </kbd>
                    </span>
                  </TooltipContent>
                </Tooltip>
              </>
            ) : (
              <>
                <Link
                  href="/dashboard"
                  prefetch={true}
                  className="-ml-1 min-w-0 rounded-xl p-1 transition-opacity outline-none hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/35"
                >
                  <BrandLogo subtitle="Bếp thông minh & AI" />
                </Link>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={toggleSidebar}
                        aria-expanded={sidebarOpen}
                        aria-controls="app-sidebar"
                        aria-label="Thu gọn thanh điều hướng"
                        className="shrink-0 text-muted-foreground hover:bg-surface-sunken hover:text-foreground"
                      />
                    }
                  >
                    <PanelLeftClose className="size-4" />
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10}>
                    <span className="flex items-center gap-2">
                      <span>Thu gọn menu</span>
                      <kbd className="rounded bg-background/20 px-1 py-0.5 font-sans text-[10px] leading-none font-semibold">
                        {shortcutHint}
                      </kbd>
                    </span>
                  </TooltipContent>
                </Tooltip>
              </>
            )}
          </div>

          {/* Navigation — grouped with clean whitespace instead of chopped lines */}
          <ScrollArea className="min-h-0 flex-1">
            <nav
              aria-label="Điều hướng chính"
              className={cn("py-2", collapsed ? "space-y-3.5 px-2" : "space-y-5 px-2.5")}
            >
              {navGroups.map((group) => (
                <div key={group.label} className="space-y-0.5">
                  {!collapsed && (
                    <p className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground/75">
                      {group.label}
                    </p>
                  )}
                  {group.items.map((item) => (
                    <SidebarNavLink
                      key={item.href}
                      item={item}
                      active={isRouteActive(pathname, item.href)}
                      collapsed={collapsed}
                      count={getBadgeCount(item)}
                    />
                  ))}
                </div>
              ))}

              {user.role === "admin" && (
                <div className="space-y-0.5 pt-1">
                  {!collapsed && (
                    <p className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground/75">
                      Hệ thống
                    </p>
                  )}
                  <SidebarNavLink
                    item={adminNavItem}
                    active={isRouteActive(pathname, "/admin")}
                    collapsed={collapsed}
                    count={0}
                  />
                </div>
              )}
            </nav>
          </ScrollArea>

          {/* User footer — floats cleanly without hard top divider */}
          <div className={cn("shrink-0", collapsed ? "p-2 pb-3" : "p-3")}>
            {collapsed ? (
              <div className="flex justify-center">
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <DropdownMenuTrigger
                          render={
                            <button
                              type="button"
                              aria-label={`Tài khoản ${user.fullName}`}
                              className="cursor-pointer rounded-full transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.96]"
                            />
                          }
                        />
                      }
                    >
                      <Avatar
                        name={user.fullName}
                        size="md"
                        tone={user.role === "admin" ? "warm" : "primary"}
                      />
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={10}>
                      <span className="block font-semibold">{user.fullName}</span>
                      <span className="block text-[11px] opacity-80">{roleLabel}</span>
                    </TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent side="right" align="end" sideOffset={10} className="w-52">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="py-2">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {user.fullName}
                        </p>
                        <p className="truncate text-[11px] font-normal text-muted-foreground">
                          {user.email}
                        </p>
                      </DropdownMenuLabel>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => router.push("/family")}>
                      <Users />
                      <span>Gia đình</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/settings")}>
                      <Settings />
                      <span>Cài đặt</span>
                    </DropdownMenuItem>
                    {user.role === "admin" && (
                      <DropdownMenuItem onClick={() => router.push("/admin")}>
                        <Shield />
                        <span>Quản trị</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={handleLogout}>
                      <LogOut />
                      <span>Đăng xuất</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-card p-2 shadow-soft">
                <Avatar
                  name={user.fullName}
                  size="md"
                  tone={user.role === "admin" ? "warm" : "primary"}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm leading-tight font-semibold text-foreground">
                    {user.fullName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{roleLabel}</p>
                </div>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={handleLogout}
                        aria-label="Đăng xuất"
                        className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive"
                      />
                    }
                  >
                    <LogOut className="size-4" />
                  </TooltipTrigger>
                  <TooltipContent side="top">Đăng xuất</TooltipContent>
                </Tooltip>
              </div>
            )}
          </div>
        </aside>

        {/* Main area */}
        <div
          className={cn(
            "flex min-h-screen flex-1 flex-col pb-20 transition-[padding-left] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none md:pb-0",
            collapsed ? "md:pl-16" : "md:pl-60"
          )}
        >
          {/* Desktop Topbar — seamless borderless header matching main canvas */}
          <header className="sticky top-0 z-30 hidden h-15 items-center justify-between gap-4 bg-background/85 px-6 backdrop-blur-md md:flex">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{routeMeta.group}</span>
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/50" />
              <span className="truncate font-heading text-sm font-semibold text-foreground">
                {routeMeta.title}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <CommandPalette role={user.role} />
              <ThemeToggle />
              <NotificationBell compact />
            </div>
          </header>

          {/* Mobile Header — seamless borderless */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-background/90 px-4 backdrop-blur-md md:hidden">
            <Link href="/dashboard" prefetch={true} className="min-w-0">
              <BrandLogo size="sm" subtitle="" />
            </Link>
            <div className="flex items-center gap-1">
              <ThemeToggle />
              <NotificationBell compact />
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-label="Mở menu tài khoản và chức năng khác"
                className="cursor-pointer rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                <Avatar
                  name={user.fullName}
                  size="sm"
                  tone={user.role === "admin" ? "warm" : "primary"}
                />
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6 md:py-7">
            {children}
          </main>
        </div>

        {/* Mobile Bottom Nav */}
        <nav
          aria-label="Điều hướng di động"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-card pb-safe md:hidden"
        >
          {mobilePrimaryNav.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            const count = getBadgeCount(item);
            const isWarning = item.badgeTone === "warning";
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 pt-2 pb-1 text-[11px] transition-colors",
                  active ? "font-semibold text-primary" : "font-medium text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "relative flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                    active && "bg-secondary"
                  )}
                >
                  <Icon className="size-4.5" />
                  {count > 0 && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute top-1 right-2.5 size-2 rounded-full ring-2 ring-card",
                        isWarning ? "bg-warning" : "bg-primary"
                      )}
                    />
                  )}
                </span>
                <span className="max-w-full truncate px-0.5">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-1 pt-2 pb-1 text-[11px] transition-colors",
              isMoreRouteActive || moreOpen
                ? "font-semibold text-primary"
                : "font-medium text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                (isMoreRouteActive || moreOpen) && "bg-secondary"
              )}
            >
              <LayoutGrid className="size-4.5" />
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
              <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface-sunken/70 p-3">
                <Avatar
                  name={user.fullName}
                  size="lg"
                  tone={user.role === "admin" ? "warm" : "primary"}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{user.fullName}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
                <Badge variant={user.role === "admin" ? "warm" : "default"}>{roleLabel}</Badge>
              </div>

              {/* Secondary routes grid */}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { href: "/ai-suggest", label: "Gợi ý AI", icon: Sparkles },
                    ...mobileSecondaryNav,
                  ] satisfies NavItem[]
                ).map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition-colors",
                        active
                          ? "border-primary/25 bg-secondary text-secondary-foreground"
                          : "border-border bg-card text-foreground hover:bg-surface-sunken"
                      )}
                    >
                      <Icon className={cn("size-4.5 shrink-0", active && "text-primary")} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}

                {user.role === "admin" && (
                  <Link
                    href="/admin"
                    prefetch={true}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition-colors",
                      isRouteActive(pathname, "/admin")
                        ? "border-primary/25 bg-secondary text-secondary-foreground"
                        : "border-border bg-card text-foreground hover:bg-surface-sunken"
                    )}
                  >
                    <Shield
                      className={cn(
                        "size-4.5 shrink-0",
                        isRouteActive(pathname, "/admin") && "text-primary"
                      )}
                    />
                    <span>Quản trị</span>
                  </Link>
                )}
              </div>

              <Button
                variant="outline"
                className="w-full justify-center border-destructive/25 text-destructive hover:bg-destructive-subtle"
                onClick={handleLogout}
              >
                <LogOut className="size-4" />
                Đăng xuất
              </Button>
            </SheetBody>
          </SheetContent>
        </Sheet>
      </div>
    </TooltipProvider>
  );
}
