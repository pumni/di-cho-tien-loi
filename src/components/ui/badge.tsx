import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-primary/15 bg-secondary text-secondary-foreground",
        success: "border-success/20 bg-success-subtle text-success",
        warning: "border-warning/25 bg-warning-subtle text-warning",
        danger: "border-destructive/25 bg-destructive-subtle text-destructive",
        warm: "border-warm/25 bg-warm-subtle text-warm",
        ai: "border-ai/25 bg-ai-subtle text-ai",
        cooler: "border-storage-cooler/25 bg-storage-cooler-subtle text-storage-cooler",
        freezer: "border-storage-freezer/25 bg-storage-freezer-subtle text-storage-freezer",
        pantry: "border-storage-pantry/25 bg-storage-pantry-subtle text-storage-pantry",
        muted: "border-transparent bg-muted text-muted-foreground",
        outline: "border-border bg-card text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
