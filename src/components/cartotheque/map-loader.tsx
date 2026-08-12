"use client";

import { Loader2 } from "lucide-react";

export function MapLoader() {
  return (
    <div className="absolute inset-0 z-[2000] flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Initialisation de la cartographie…
        </p>
      </div>
    </div>
  );
}
