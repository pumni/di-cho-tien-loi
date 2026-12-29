import { cn } from "@/lib/utils";

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const iconSizeMap = {
  sm: "h-8 w-8 rounded-xl",
  md: "h-9 w-9 rounded-xl",
  lg: "h-12 w-12 rounded-2xl",
};

export function BrandMark({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center bg-primary text-primary-foreground shadow-soft ring-1 ring-primary/15",
        iconSizeMap[size],
        className
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={cn(
          size === "lg" ? "h-8 w-8" : size === "sm" ? "h-5 w-5" : "h-6 w-6"
        )}
      >
        <path
          d="M35.5 22.5C38.5 15 45.5 12.5 50 13.5C49 18.5 45.5 24 38.5 25.5C36.8 25.9 35 24.4 35.5 22.5Z"
          fill="#F2B84B"
        />
        <path
          d="M22.5 26C22.5 20.5 26.8 16.5 32 16.5C37.2 16.5 41.5 20.5 41.5 26"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M15.5 26.5H48.5C49.9 26.5 50.9 27.8 50.5 29.2L46.4 45.1C45.7 47.7 43.4 49.5 40.7 49.5H23.3C20.6 49.5 18.3 47.7 17.6 45.1L13.5 29.2C13.1 27.8 14.1 26.5 15.5 26.5Z"
          fill="currentColor"
        />
        <path
          d="M25.5 33.5V42.5M32 33.5V42.5M38.5 33.5V42.5"
          stroke="var(--primary)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function BrandLogo({
  compact = false,
  subtitle = "Bếp thông minh & AI",
  size = "md",
  className,
}: BrandLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 min-w-0", className)}>
      <BrandMark size={size} />
      {!compact && (
        <div className="min-w-0">
          <p
            className="font-bold text-foreground leading-none tracking-tight truncate"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            <span className={size === "sm" ? "text-sm" : "text-[15px]"}>
              Đi Chợ Tiện Lợi
            </span>
          </p>
          {subtitle && (
            <p className="text-[11px] text-muted-foreground mt-1 leading-none truncate">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
