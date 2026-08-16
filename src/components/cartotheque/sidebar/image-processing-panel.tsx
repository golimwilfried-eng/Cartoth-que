"use client";

import { type RefObject } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import {
  type ImageFilter,
} from "@/lib/carto/types";
import { FILTER_LABELS } from "@/lib/carto/image-processing";
import { Image, Camera, RotateCcw } from "lucide-react";
import { downloadBlob } from "@/lib/carto/download";

interface Props {
  managerRef: RefObject<any>;
}

const FILTERS: ImageFilter[] = [
  "none", "ndvi", "ndwi", "grayscale", "contrast", "invert", "thermal"
];

export function ImageProcessingPanel({ managerRef }: Props) {
  const imageFilter = useCartoStore((s) => s.imageFilter);
  const setImageFilter = useCartoStore((s) => s.setImageFilter);
  const baseLayer = useCartoStore((s) => s.baseLayer);
  const pushToast = useCartoStore((s) => s.pushToast);

  function handleFilterChange(filter: ImageFilter) {
    setImageFilter({
      filter,
      enabled: filter !== "none",
    });
    if (filter !== "none") {
      pushToast("info", `Filtre « ${FILTER_LABELS[filter]} » appliqué.`);
    } else {
      pushToast("info", "Filtre désactivé.");
    }
  }

  function handleIntensityChange(value: number[]) {
    setImageFilter({ intensity: value[0] / 100 });
  }

  async function handleSnapshot() {
    pushToast("info", "Capture de la vue courante en cours…");
    try {
      const dataUrl = await managerRef.current?.captureSnapshot();
      if (!dataUrl) {
        pushToast("error", "Échec de la capture. Réessayez.");
        return;
      }
      // Convert data URL to blob and download
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      downloadBlob(blob, `cartotheque-snapshot-${Date.now()}.png`, "image/png");
      pushToast("success", "Capture PNG téléchargée.");
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Échec de la capture.");
    }
  }

  function handleReset() {
    setImageFilter({ filter: "none", intensity: 0.8, enabled: false });
    pushToast("info", "Filtres réinitialisés.");
  }

  const isSatellite = baseLayer === "satellite";

  return (
    <Panel
      title="Traitement d'imagerie"
      description="Filtres avancés pour l'analyse visuelle (NDVI, NDWI, thermique, etc.)."
      icon={<Image className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        {!isSatellite && (
          <div className="rounded-md bg-amber-50 p-2 dark:bg-amber-950/40">
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              💡 Pour de meilleurs résultats, passez au fond <b>Satellite (Esri)</b> — les filtres NDVI/NDWI sont conçus pour l'imagerie RGB.
            </p>
          </div>
        )}

        <div>
          <Label htmlFor="img-filter" className="text-[11px] text-muted-foreground">
            Filtre
          </Label>
          <Select
            value={imageFilter.filter}
            onValueChange={(v) => handleFilterChange(v as ImageFilter)}
          >
            <SelectTrigger id="img-filter" className="mt-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.map((f) => (
                <SelectItem key={f} value={f} className="text-sm">
                  {FILTER_LABELS[f]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="img-intensity" className="text-[11px] text-muted-foreground">
              Intensité
            </Label>
            <span className="text-[11px] font-mono text-muted-foreground">
              {Math.round(imageFilter.intensity * 100)}%
            </span>
          </div>
          <Slider
            id="img-intensity"
            value={[Math.round(imageFilter.intensity * 100)]}
            onValueChange={handleIntensityChange}
            min={0}
            max={100}
            step={5}
            className="mt-2"
            disabled={imageFilter.filter === "none"}
          />
        </div>

        <div className="flex items-center justify-between rounded-md border bg-muted/30 px-2 py-1.5">
          <Label htmlFor="img-enabled" className="text-[11px] font-medium">
            Filtre actif
          </Label>
          <Switch
            id="img-enabled"
            checked={imageFilter.enabled && imageFilter.filter !== "none"}
            onCheckedChange={(v) => setImageFilter({ enabled: v })}
            disabled={imageFilter.filter === "none"}
          />
        </div>

        {/* Filter descriptions */}
        {imageFilter.filter !== "none" && (
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] leading-snug text-muted-foreground">
              {imageFilter.filter === "ndvi" && "🌱 NDVI (Normalized Difference Vegetation Index) — approximation à partir de tuiles RGB. La végétation apparaît en vert, le sol nu en brun."}
              {imageFilter.filter === "ndwi" && "💧 NDWI (Normalized Difference Water Index) — met en évidence les surfaces d'eau en bleu."}
              {imageFilter.filter === "grayscale" && "⚫ Niveaux de gris — utile pour l'impression noir & blanc."}
              {imageFilter.filter === "contrast" && "🔆 Contraste renforcé — fait ressortir les détails."}
              {imageFilter.filter === "invert" && "🔄 Couleurs inversées — effet négatif photo."}
              {imageFilter.filter === "thermal" && "🌡️ Carte thermique — mappe la luminosité sur une palette bleu-rouge-jaune."}
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={handleSnapshot}
            title="Capturer la vue courante en PNG (avec filtres appliqués)"
          >
            <Camera className="h-3.5 w-3.5" />
            Capture PNG
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={handleReset}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser
          </Button>
        </div>
      </div>
    </Panel>
  );
}
