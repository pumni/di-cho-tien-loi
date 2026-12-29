"use client";

import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import type * as React from "react";
import { cn } from "@/lib/utils";

const scrollbarClassName = cn(
  "flex touch-none p-0.5 select-none",
  "pointer-events-none opacity-0 transition-opacity duration-200",
  "data-hovering:pointer-events-auto data-hovering:opacity-100",
  "data-scrolling:pointer-events-auto data-scrolling:opacity-100 data-scrolling:duration-0",
  "motion-reduce:transition-none"
);

const thumbClassName = cn(
  "relative rounded-full bg-scrollbar-thumb transition-colors duration-150",
  "hover:bg-scrollbar-thumb-hover active:bg-scrollbar-thumb-active",
  "data-scrolling:bg-scrollbar-thumb-active motion-reduce:transition-none"
);

function ScrollArea({
  className,
  viewportClassName,
  contentClassName,
  children,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.Root.Props & {
  viewportClassName?: string;
  contentClassName?: string;
  orientation?: "vertical" | "horizontal" | "both";
}) {
  const showVertical = orientation !== "horizontal";
  const showHorizontal = orientation !== "vertical";

  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("group/scroll-area relative overflow-hidden", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className={cn(
          "size-full max-h-[inherit] overscroll-contain rounded-[inherit] outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset",
          viewportClassName
        )}
      >
        <ScrollAreaPrimitive.Content data-slot="scroll-area-content" className={contentClassName}>
          {children}
        </ScrollAreaPrimitive.Content>
      </ScrollAreaPrimitive.Viewport>

      {showVertical && (
        <ScrollAreaPrimitive.Scrollbar
          data-slot="scroll-area-scrollbar"
          orientation="vertical"
          className={cn("justify-center data-[orientation=vertical]:w-2.5", scrollbarClassName)}
        >
          <ScrollAreaPrimitive.Thumb
            data-slot="scroll-area-thumb"
            className={cn("data-[orientation=vertical]:w-1.5", thumbClassName)}
          />
        </ScrollAreaPrimitive.Scrollbar>
      )}

      {showHorizontal && (
        <ScrollAreaPrimitive.Scrollbar
          data-slot="scroll-area-scrollbar"
          orientation="horizontal"
          className={cn("items-center data-[orientation=horizontal]:h-2.5", scrollbarClassName)}
        >
          <ScrollAreaPrimitive.Thumb
            data-slot="scroll-area-thumb"
            className={cn("data-[orientation=horizontal]:h-1.5", thumbClassName)}
          />
        </ScrollAreaPrimitive.Scrollbar>
      )}

      {orientation === "both" && (
        <ScrollAreaPrimitive.Corner data-slot="scroll-area-corner" className="bg-transparent" />
      )}
    </ScrollAreaPrimitive.Root>
  );
}

export { ScrollArea };
export type ScrollAreaProps = React.ComponentProps<typeof ScrollArea>;
