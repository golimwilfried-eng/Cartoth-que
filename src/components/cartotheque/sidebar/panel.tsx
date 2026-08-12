"use client";

import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PanelProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  defaultOpen?: boolean;
}

export function Panel({
  title,
  description,
  icon,
  children,
  className,
}: PanelProps) {
  return (
    <section
      className={cn(
        "rounded-lg border bg-card shadow-sm",
        className
      )}
    >
      <header className="flex items-start gap-2 border-b bg-muted/30 px-3 py-2">
        {icon && (
          <div className="mt-0.5 text-muted-foreground">{icon}</div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold tracking-wide text-foreground">
            {title}
          </h3>
          {description && (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}
