import * as React from "react";
import { cn } from "@/lib/utils";

// Re-export shadcn/ui base-nova components from their dedicated modules
export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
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
        "flex w-full border border-input bg-card text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:pointer-events-none disabled:opacity-50",
        uiSize === "sm"
          ? "h-8 rounded-md px-2.5 py-1 text-xs"
          : "h-9 rounded-lg px-3 py-1.5 text-sm",
        className
      )}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="page-header"
      className={cn(
        "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3",
        className
      )}
    >
      <div className="space-y-0.5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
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
      className={cn("text-3xl font-bold tracking-tight tabular-nums", className)}
      {...props}
    />
  );
}
