"use client";

import { type RefObject } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import {
  type PrintConfig,
} from "@/lib/carto/types";
import { Printer, FileText } from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function PrintPanel({ managerRef }: Props) {
  const printConfig = useCartoStore((s) => s.printConfig);
  const setPrintConfig = useCartoStore((s) => s.setPrintConfig);
  const setPrintMode = useCartoStore((s) => s.setPrintMode);
  const layers = useCartoStore((s) => s.layers);
  const zone = useCartoStore((s) => s.zone);
  const pushToast = useCartoStore((s) => s.pushToast);

  function handleEnterPrintMode() {
    if (layers.filter((l) => l.visible).length === 0) {
      pushToast(
        "warning",
        "Aucune couche visible. Ajoutez / affichez au moins une couche avant la mise en page."
      );
      return;
    }
    setPrintMode(true);
    setTimeout(() => managerRef.current?.invalidateSize(), 250);
  }

  return (
    <Panel
      title="Carte pour rapport"
      description="Mise en page A4/A3 — titre, légende, flèche du nord, échelle."
      icon={<Printer className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        <div>
          <Label htmlFor="print-title" className="text-[11px] text-muted-foreground">
            Titre de la carte
          </Label>
          <Input
            id="print-title"
            value={printConfig.title}
            onChange={(e) => setPrintConfig({ title: e.target.value })}
            placeholder="Ex : Hydrologie de la zone d'étude"
            className="mt-1 h-9 text-sm"
          />
        </div>
        <div>
          <Label htmlFor="print-subtitle" className="text-[11px] text-muted-foreground">
            Sous-titre / localisation
          </Label>
          <Input
            id="print-subtitle"
            value={printConfig.subtitle}
            onChange={(e) => setPrintConfig({ subtitle: e.target.value })}
            placeholder="Ex : Commune de Korhogo, Côte d'Ivoire"
            className="mt-1 h-9 text-sm"
          />
        </div>
        <div>
          <Label htmlFor="print-author" className="text-[11px] text-muted-foreground">
            Auteur / Bureau d'études
          </Label>
          <Input
            id="print-author"
            value={printConfig.author}
            onChange={(e) => setPrintConfig({ author: e.target.value })}
            className="mt-1 h-9 text-sm"
          />
        </div>
        <div>
          <Label htmlFor="print-source" className="text-[11px] text-muted-foreground">
            Source des données
          </Label>
          <Input
            id="print-source"
            value={printConfig.source}
            onChange={(e) => setPrintConfig({ source: e.target.value })}
            className="mt-1 h-9 text-sm"
          />
        </div>
        <div>
          <Label htmlFor="print-format" className="text-[11px] text-muted-foreground">
            Format de page
          </Label>
          <Select
            value={printConfig.format}
            onValueChange={(v) =>
              setPrintConfig({ format: v as PrintConfig["format"] })
            }
          >
            <SelectTrigger id="print-format" className="mt-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="a4-landscape" className="text-sm">A4 paysage</SelectItem>
              <SelectItem value="a4-portrait" className="text-sm">A4 portrait</SelectItem>
              <SelectItem value="a3-landscape" className="text-sm">A3 paysage</SelectItem>
              <SelectItem value="a3-portrait" className="text-sm">A3 portrait</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 pt-1">
          <div className="flex items-center gap-2">
            <Checkbox
              id="opt-north"
              checked={printConfig.northArrow}
              onCheckedChange={(v) => setPrintConfig({ northArrow: v === true })}
            />
            <Label htmlFor="opt-north" className="text-[11px]">
              Flèche du nord
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="opt-legend"
              checked={printConfig.legend}
              onCheckedChange={(v) => setPrintConfig({ legend: v === true })}
            />
            <Label htmlFor="opt-legend" className="text-[11px]">
              Légende
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="opt-scale"
              checked={printConfig.scaleBar}
              onCheckedChange={(v) => setPrintConfig({ scaleBar: v === true })}
            />
            <Label htmlFor="opt-scale" className="text-[11px]">
              Échelle
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="opt-coords"
              checked={printConfig.coordinates}
              onCheckedChange={(v) => setPrintConfig({ coordinates: v === true })}
            />
            <Label htmlFor="opt-coords" className="text-[11px]">
              Coordonnées
            </Label>
          </div>
        </div>

        <Button
          onClick={handleEnterPrintMode}
          className="mt-1 h-9 gap-1.5"
          disabled={layers.filter((l) => l.visible).length === 0}
        >
          <FileText className="h-3.5 w-3.5" />
          Aperçu carte pour rapport
        </Button>

        {zone.bbox && (
          <p className="text-[11px] text-muted-foreground">
            La zone d'étude sera encadrée sur la carte finale.
          </p>
        )}
      </div>
    </Panel>
  );
}
