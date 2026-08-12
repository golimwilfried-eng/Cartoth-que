"use client";

import { type RefObject } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { useCartoStore } from "@/lib/store/carto-store";
import { Ruler, Trash2, Layers3 } from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function MeasurePanel({ managerRef }: Props) {
  const measureCount = useCartoStore((s) => s.measureCount);
  const pushToast = useCartoStore((s) => s.pushToast);

  return (
    <Panel
      title="Mesures"
      description="Outils règle (distance) et polygone (surface) en haut à droite de la carte."
      icon={<Ruler className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border bg-muted/30 p-2 text-center">
            <p className="text-[11px] font-medium">📏 Distance</p>
            <p className="text-[10px] text-muted-foreground">Outil polyline</p>
          </div>
          <div className="rounded-md border bg-muted/30 p-2 text-center">
            <p className="text-[11px] font-medium">📐 Surface</p>
            <p className="text-[10px] text-muted-foreground">Outil polygone</p>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">
            {measureCount > 0
              ? `${measureCount} mesure${measureCount > 1 ? "s" : ""} active${measureCount > 1 ? "s" : ""}`
              : "Aucune mesure"}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={measureCount === 0}
            onClick={() => {
              managerRef.current?.clearMeasures();
              pushToast("info", "Mesures effacées.");
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Effacer
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={() => {
            const visible = managerRef.current?.toggleLegend();
            pushToast("info", `Légende ${visible ? "activée" : "désactivée"}.`);
          }}
        >
          <Layers3 className="h-3.5 w-3.5" />
          Légende sur carte
        </Button>
      </div>
    </Panel>
  );
}
