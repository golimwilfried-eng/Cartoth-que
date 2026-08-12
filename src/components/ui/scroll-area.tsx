"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * ScrollArea — simplified native scroll implementation.
 *
 * Uses native overflow-y-auto with a styled scrollbar (visible permanently).
 * More reliable than Radix ScrollArea for sidebar use cases where the
 * scrollbar must always be visible.
 */
function ScrollArea({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="scroll-area"
      className={cn("relative overflow-y-auto overflow-x-hidden carto-scroll", className)}
      {...props}
    >
      {children}
    </div>
  )
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<"div"> & { orientation?: "vertical" | "horizontal" }) {
  // No-op: scrollbar is handled natively by the ScrollArea div.
  // This component exists only for backward compatibility with existing imports.
  return null
}

export { ScrollArea, ScrollBar }
