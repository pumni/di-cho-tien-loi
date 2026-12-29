import * as React from "react";
import { cn } from "@/lib/utils";

// Re-export shadcn/ui base-nova components from their dedicated modules
export {
  Card,
  cardVariants,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  type CardProps,
} from "./card";
export { Badge, badgeVariants, type BadgeProps } from "./badge";
export {
  Alert,
  AlertTitle,
  AlertDescription,
  alertVariants,
  type AlertProps,
} from "./alert";
export { Input } from "./input";
export { Textarea } from "./textarea";
export { Label } from "./label";
export { Skeleton } from "./skeleton";
export { Separator } from "./separator";
export { Checkbox } from "./checkbox";
export { Progress, type ProgressProps } from "./progress";
export { Avatar, getInitials, type AvatarProps } from "./avatar";
export { EmptyState } from "./empty-state";
export { Tabs, TabsList, TabsTrigger, TabsContent } from "./tabs";
export { toast, toastManager } from "./toast";

/**
 * Styled native <select> kept for backwards compatibility during migration.
 * Prefer `SelectRoot / SelectTrigger / SelectContent / SelectItem` from `./select`
 * for new interactive pickers.
 */
export function Select({
  className,
  uiSize = "default",
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  uiSize?: "default" | "sm";
}) {
  return (
    <select
      data-slot="select"
      className={cn(
        "flex w-full border border-input bg-card text-foreground shadow-soft transition-colors outline-none cursor-pointer focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:pointer-events-none disabled:opacity-50",
        uiSize === "sm"
          ? "h-8.5 rounded-lg px-2.5 py-1 text-xs"
          : "h-9.5 rounded-xl px-3 py-1.5 text-sm",
        className
      )}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  eyebrow,
  action,
  className,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="page-header"
      className={cn(
        "flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-1",
        className
      )}
    >
      <div className="space-y-1 min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">
            {eyebrow}
          </p>
        )}
        <h1
          data-slot="page-title"
          className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground leading-tight"
        >
          {title}
        </h1>
        {description && (
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function KpiValue({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="kpi-value"
      className={cn(
        "text-3xl font-bold tracking-tight tabular-nums leading-none",
        className
      )}
      style={{ fontFamily: "var(--font-heading)" }}
      {...props}
    />
  );
}
