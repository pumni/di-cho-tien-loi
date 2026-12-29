"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 outline-none select-none cursor-pointer active:scale-[0.98] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-soft hover:bg-primary-hover",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent",
        warm:
          "bg-warm text-warm-foreground shadow-soft hover:bg-warm/90",
        ai:
          "bg-primary text-primary-foreground shadow-soft hover:bg-primary-hover",
        outline:
          "border border-border bg-card text-foreground shadow-soft hover:bg-surface-sunken hover:border-input",
        ghost:
          "text-foreground hover:bg-surface-sunken",
        destructive:
          "bg-destructive text-destructive-foreground shadow-soft hover:bg-destructive/90",
      },
      size: {
        default: "h-9.5 px-4 py-2",
        sm: "h-8.5 rounded-lg px-3 text-xs",
        xs: "h-7 rounded-lg px-2.5 text-xs",
        lg: "h-11 rounded-xl px-6 text-[15px] font-semibold",
        icon: "h-9 w-9 rounded-xl",
        "icon-sm": "h-7.5 w-7.5 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends ButtonPrimitive.Props,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
