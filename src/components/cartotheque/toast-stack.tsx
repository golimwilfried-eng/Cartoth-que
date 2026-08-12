"use client";

import { useCartoStore } from "@/lib/store/carto-store";
import { cn } from "@/lib/utils";
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from "lucide-react";

export function ToastStack() {
  const toasts = useCartoStore((s) => s.toasts);
  const dismiss = useCartoStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[3000] flex w-80 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "carto-toast pointer-events-auto flex items-start gap-2 rounded-md border bg-background p-3 shadow-lg ring-1",
            t.kind === "success" && "border-emerald-500/40 ring-emerald-500/20",
            t.kind === "info" && "border-blue-500/40 ring-blue-500/20",
            t.kind === "warning" && "border-amber-500/40 ring-amber-500/20",
            t.kind === "error" && "border-red-500/40 ring-red-500/20"
          )}
        >
          <div className="mt-0.5 shrink-0">
            {t.kind === "success" && (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            )}
            {t.kind === "info" && (
              <Info className="h-4 w-4 text-blue-600" />
            )}
            {t.kind === "warning" && (
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            )}
            {t.kind === "error" && (
              <XCircle className="h-4 w-4 text-red-600" />
            )}
          </div>
          <p className="flex-1 text-sm leading-snug text-foreground">
            {t.message}
          </p>
          <button
            onClick={() => dismiss(t.id)}
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
            aria-label="Fermer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
