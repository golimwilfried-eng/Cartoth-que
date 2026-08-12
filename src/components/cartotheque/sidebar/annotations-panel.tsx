"use client";

import { type RefObject } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCartoStore } from "@/lib/store/carto-store";
import type { AnnotationTool } from "@/lib/carto/types";
import {
  MapPin,
  Circle,
  Type,
  Spline,
  Minus,
  Hexagon,
  Eraser,
  Trash2,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  managerRef: RefObject<any>;
}

const TOOLS: { tool: AnnotationTool; label: string; icon: typeof MapPin; desc: string }[] = [
  { tool: "marker", label: "Marqueur", icon: MapPin, desc: "Point d'intérêt" },
  { tool: "circle", label: "Cercle", icon: Circle, desc: "Zone tampon circulaire" },
  { tool: "text", label: "Texte", icon: Type, desc: "Étiquette" },
  { tool: "freehand", label: "Freehand", icon: Spline, desc: "Tracé libre" },
  { tool: "boundary-polyline", label: "Ligne", icon: Minus, desc: "Limite linéaire" },
  { tool: "boundary-polygon", label: "Polygone", icon: Hexagon, desc: "Limite surfacique" },
];

export function AnnotationsPanel({ managerRef }: Props) {
  const annotationTool = useCartoStore((s) => s.annotationTool);
  const setAnnotationTool = useCartoStore((s) => s.setAnnotationTool);
  const annotationColor = useCartoStore((s) => s.annotationColor);
  const setAnnotationColor = useCartoStore((s) => s.setAnnotationColor);
  const annotationText = useCartoStore((s) => s.annotationText);
  const setAnnotationText = useCartoStore((s) => s.setAnnotationText);
  const annotations = useCartoStore((s) => s.annotations);
  const clearAnnotations = useCartoStore((s) => s.clearAnnotations);
  const pushToast = useCartoStore((s) => s.pushToast);

  function handleSelectTool(tool: AnnotationTool) {
    if (annotationTool === tool) {
      // toggle off
      setAnnotationTool("none");
      return;
    }
    setAnnotationTool(tool);
    if (tool === "marker" || tool === "text" || tool === "circle" ||
        tool === "freehand" || tool === "boundary-polyline" || tool === "boundary-polygon") {
      pushToast("info", `Outil « ${TOOLS.find((t) => t.tool === tool)?.label} » activé. Cliquez sur la carte.`);
    }
  }

  function exportAnnotations() {
    if (annotations.features.length === 0) {
      pushToast("warning", "Aucune annotation à exporter.");
      return;
    }
    const blob = new Blob([JSON.stringify(annotations, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "annotations.geojson";
    a.click();
    URL.revokeObjectURL(url);
    pushToast("success", `${annotations.features.length} annotations exportées.`);
  }

  return (
    <Panel
      title="Annotations & tracé de limites"
      description="Ajoutez des marqueurs, cercles, étiquettes et tracés libres sur la carte."
      icon={<MapPin className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        {/* Tool grid */}
        <div className="grid grid-cols-3 gap-1.5">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            const active = annotationTool === t.tool;
            return (
              <button
                key={t.tool}
                onClick={() => handleSelectTool(t.tool)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-md border p-2 transition-colors",
                  active
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-border hover:bg-muted/60"
                )}
                title={t.desc}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="text-[10px] font-medium">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Color + Text */}
        <div className="flex items-center gap-2">
          <Label htmlFor="annotation-color" className="text-[11px] text-muted-foreground shrink-0">
            Couleur
          </Label>
          <input
            id="annotation-color"
            type="color"
            value={annotationColor}
            onChange={(e) => setAnnotationColor(e.target.value)}
            className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
          />
          <div className="flex-1" />
          <span className="text-[11px] text-muted-foreground">
            {annotations.features.length} annotation{annotations.features.length > 1 ? "s" : ""}
          </span>
        </div>

        {annotationTool === "text" && (
          <div>
            <Label htmlFor="annotation-text" className="text-[11px] text-muted-foreground">
              Texte de l'étiquette
            </Label>
            <Input
              id="annotation-text"
              value={annotationText}
              onChange={(e) => setAnnotationText(e.target.value)}
              placeholder="Ex : Site A, Point de prélèvement, …"
              className="mt-1 h-9 text-sm"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              Saisissez le texte, puis cliquez sur la carte pour le positionner.
            </p>
          </div>
        )}

        {annotationTool !== "none" && annotationTool !== "text" && (
          <div className="rounded-md bg-blue-50 p-2 dark:bg-blue-950/40">
            <p className="text-[11px] text-blue-700 dark:text-blue-300">
              {annotationTool === "marker" && "Cliquez sur la carte pour déposer un marqueur."}
              {annotationTool === "circle" && "Cliquez-glissez pour dessiner un cercle (rayon = distance)."}
              {annotationTool === "freehand" && "Cliquez successivement pour tracer une ligne libre. Double-cliquez pour finir."}
              {annotationTool === "boundary-polyline" && "Tracez une ligne point par point. Double-cliquez pour finir."}
              {annotationTool === "boundary-polygon" && "Cliquez les sommets du polygone. Double-cliquez pour fermer."}
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={annotations.features.length === 0}
            onClick={exportAnnotations}
          >
            <Download className="h-3.5 w-3.5" />
            Exporter
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs text-red-600 hover:bg-red-50"
            disabled={annotations.features.length === 0}
            onClick={() => {
              clearAnnotations();
              pushToast("info", "Annotations effacées.");
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Effacer
          </Button>
        </div>
      </div>
    </Panel>
  );
}
