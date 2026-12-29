"use client";

import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const avatarVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-subtle font-semibold select-none",
  {
    variants: {
      size: {
        sm: "h-7 w-7 text-[11px]",
        md: "h-9 w-9 text-xs",
        lg: "h-11 w-11 text-sm",
      },
      tone: {
        primary: "bg-secondary text-secondary-foreground",
        warm: "bg-warm-subtle text-warm",
        ai: "bg-ai-subtle text-ai",
      },
    },
    defaultVariants: {
      size: "md",
      tone: "primary",
    },
  }
);

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface AvatarProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof avatarVariants> {
  name?: string;
  src?: string | null;
}

export function Avatar({
  name,
  src,
  size,
  tone,
  className,
  children,
  ...props
}: AvatarProps) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      className={cn(avatarVariants({ size, tone }), className)}
      {...props}
    >
      {src && (
        <AvatarPrimitive.Image
          src={src}
          alt={name ?? "Ảnh đại diện"}
          className="h-full w-full object-cover"
        />
      )}
      <AvatarPrimitive.Fallback className="flex h-full w-full items-center justify-center">
        {children ?? (name ? getInitials(name) : "?")}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
