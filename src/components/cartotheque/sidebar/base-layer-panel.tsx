"use client";

import { Panel } from "./panel";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import { BASE_LAYERS, type BaseLayerKey } from "@/lib/carto/types";
import { Layers } from "lucide-react";

export function BaseLayerPanel() {
  const baseLayer = useCartoStore((s) => s.baseLayer);
  const setBaseLayer = useCartoStore((s) => s.setBaseLayer);

  return (
    <Panel
      title="Fond de carte"
      description="Choisissez le rendu de base"
      icon={<Layers className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="base-layer" className="text-[11px] text-muted-foreground">
          Type de fond
        </Label>
        <Select
          value={baseLayer}
          onValueChange={(v) => setBaseLayer(v as BaseLayerKey)}
        >
          <SelectTrigger id="base-layer" className="h-9 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(BASE_LAYERS) as BaseLayerKey[]).map((k) => (
              <SelectItem key={k} value={k} className="text-sm">
                {BASE_LAYERS[k].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Panel>
  );
}
