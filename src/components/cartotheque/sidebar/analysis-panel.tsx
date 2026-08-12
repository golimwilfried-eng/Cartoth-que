"use client";

import { type RefObject, useState } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import {
  bufferFeatures,
  dissolvePolygons,
  intersectFeatures,
  differenceFeatures,
  convexHull,
  voronoiFromPoints,
  tessellate,
  computeCentroid,
  boundingBox,
  computeZoneStats,
  formatAreaSmart,
  formatLengthSmart,
} from "@/lib/carto/spatial-analysis";
import {
  CircleDot,
  Combine,
  Layers,
  Scissors,
  Hexagon,
  Triangle,
  Crosshair,
  Square,
  BarChart3,
  Target,
} from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

type Operation =
  | "buffer"
  | "dissolve"
  | "intersect"
  | "difference"
  | "convex-hull"
  | "voronoi"
  | "tessellate"
  | "centroid"
  | "bbox"
  | "stats";

const OPERATIONS: { op: Operation; label: string; icon: typeof CircleDot; desc: string; needsClip?: boolean }[] = [
  { op: "buffer", label: "Buffer", icon: CircleDot, desc: "Zone tampon" },
  { op: "dissolve", label: "Dissoudre", icon: Combine, desc: "Fusionner polygones" },
  { op: "intersect", label: "Intersection", icon: Layers, desc: "Couper par couche", needsClip: true },
  { op: "difference", label: "Différence", icon: Scissors, desc: "Soustraire couche", needsClip: true },
  { op: "convex-hull", label: "Enveloppe convexe", icon: Hexagon, desc: "Polygone englobant" },
  { op: "voronoi", label: "Voronoi", icon: Triangle, desc: "Tessellation de Dirichlet" },
  { op: "tessellate", label: "Triangulation", icon: Triangle, desc: "Tin / Delaunay" },
  { op: "centroid", label: "Centroïde", icon: Crosshair, desc: "Centre de gravité" },
  { op: "bbox", label: "BBOX", icon: Square, desc: "Emprise rectangulaire" },
  { op: "stats", label: "Statistiques", icon: BarChart3, desc: "Compter / mesurer" },
];

export function AnalysisPanel({ managerRef }: Props) {
  const layers = useCartoStore((s) => s.layers);
  const addLayer = useCartoStore((s) => s.addLayer);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const addAnalysisResult = useCartoStore((s) => s.addAnalysisResult);
  const analysisHistory = useCartoStore((s) => s.analysisHistory);

  const [sourceLayerId, setSourceLayerId] = useState<string>("");
  const [clipLayerId, setClipLayerId] = useState<string>("");
  const [bufferDist, setBufferDist] = useState<number>(500);

  const sourceLayer = layers.find((l) => l.id === sourceLayerId) ?? layers[0];
  const clipLayer = layers.find((l) => l.id === clipLayerId);

  function handleRun(op: Operation) {
    if (!sourceLayer) {
      pushToast("warning", "Aucune couche source. Importez ou téléchargez d'abord une couche.");
      return;
    }

    let result: GeoJSON.FeatureCollection | null = null;
    let summary = "";

    try {
      switch (op) {
        case "buffer": {
          result = bufferFeatures(sourceLayer.geojson, bufferDist);
          summary = `Buffer ${bufferDist}m — ${result.features.length} polygones`;
          break;
        }
        case "dissolve": {
          result = dissolvePolygons(sourceLayer.geojson);
          summary = `Dissolution — ${result.features.length} polygone(s)`;
          break;
        }
        case "intersect": {
          if (!clipLayer) {
            pushToast("warning", "Sélectionnez une couche de découpe.");
            return;
          }
          result = intersectFeatures(sourceLayer.geojson, clipLayer.geojson);
          summary = `Intersection — ${result.features.length} entités`;
          break;
        }
        case "difference": {
          if (!clipLayer) {
            pushToast("warning", "Sélectionnez une couche à soustraire.");
            return;
          }
          result = differenceFeatures(sourceLayer.geojson, clipLayer.geojson);
          summary = `Différence — ${result.features.length} entités`;
          break;
        }
        case "convex-hull": {
          result = convexHull(sourceLayer.geojson);
          summary = `Enveloppe convexe — ${result.features.length} polygone`;
          break;
        }
        case "voronoi": {
          result = voronoiFromPoints(sourceLayer.geojson);
          summary = `Voronoi — ${result.features.length} cellules`;
          break;
        }
        case "tessellate": {
          result = tessellate(sourceLayer.geojson);
          summary = `Triangulation Delaunay — ${result.features.length} triangles`;
          break;
        }
        case "centroid": {
          result = computeCentroid(sourceLayer.geojson);
          summary = `Centroïde calculé`;
          break;
        }
        case "bbox": {
          result = boundingBox(sourceLayer.geojson);
          summary = `Emprise (bbox) calculée`;
          break;
        }
        case "stats": {
          const stats = computeZoneStats(sourceLayer.geojson);
          const lines: string[] = [
            `Total : ${stats.totalFeatures} entités`,
            `Surface : ${formatAreaSmart(stats.totalAreaM2)}`,
            `Longueur : ${formatLengthSmart(stats.totalLengthM)}`,
            `Par type :`,
          ];
          for (const [type, s] of Object.entries(stats.byType)) {
            const parts = [`${s.count} ${type}`];
            if (s.areaM2) parts.push(`(${formatAreaSmart(s.areaM2)})`);
            if (s.lengthM) parts.push(`(${formatLengthSmart(s.lengthM)})`);
            lines.push(`  • ${parts.join(" ")}`);
          }
          const msg = lines.join("\n");
          pushToast("success", msg);
          setStatus(msg.replace(/\n/g, " | "));
          addAnalysisResult({
            id: `a${Date.now()}`,
            kind: "stats",
            inputLayerIds: [sourceLayer.id],
            summary: `Stats : ${stats.totalFeatures} entités, ${formatAreaSmart(stats.totalAreaM2)}`,
            createdAt: Date.now(),
          });
          return;
        }
      }

      if (!result || result.features.length === 0) {
        pushToast("warning", `Opération « ${op} » : aucun résultat.`);
        return;
      }

      const opLabel = OPERATIONS.find((o) => o.op === op)?.label ?? op;
      addLayer({
        name: `${sourceLayer.name} — ${opLabel}`,
        geojson: result,
        source: "analysis",
        visible: true,
        featureCount: result.features.length,
        kind: op === "buffer" ? "buffer" : "default",
      });

      pushToast("success", `${opLabel} : ${result.features.length} entités générées.`);
      addAnalysisResult({
        id: `a${Date.now()}`,
        kind: op,
        inputLayerIds: clipLayer && OPERATIONS.find((o) => o.op === op)?.needsClip
          ? [sourceLayer.id, clipLayer.id]
          : [sourceLayer.id],
        summary,
        createdAt: Date.now(),
      });
    } catch (err) {
      pushToast("error", `Erreur : ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return (
    <Panel
      title="Analyse spatiale avancée"
      description="Buffer, intersection, dissolve, Voronoi, statistiques de zone, etc."
      icon={<Target className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        {layers.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            Aucune couche disponible. Importez ou téléchargez d'abord une couche.
          </p>
        ) : (
          <>
            <div>
              <Label htmlFor="analysis-source" className="text-[11px] text-muted-foreground">
                Couche source
              </Label>
              <Select
                value={sourceLayerId || layers[0]?.id || ""}
                onValueChange={setSourceLayerId}
              >
                <SelectTrigger id="analysis-source" className="mt-1 h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {layers.map((l) => (
                    <SelectItem key={l.id} value={l.id} className="text-sm">
                      {l.name} ({l.featureCount})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="analysis-clip" className="text-[11px] text-muted-foreground">
                Couche de découpe (intersection / différence)
              </Label>
              <Select
                value={clipLayerId}
                onValueChange={setClipLayerId}
              >
                <SelectTrigger id="analysis-clip" className="mt-1 h-9 text-sm">
                  <SelectValue placeholder="— Aucune —" />
                </SelectTrigger>
                <SelectContent>
                  {layers
                    .filter((l) => l.id !== (sourceLayer?.id ?? ""))
                    .map((l) => (
                      <SelectItem key={l.id} value={l.id} className="text-sm">
                        {l.name} ({l.featureCount})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="analysis-buffer" className="text-[11px] text-muted-foreground">
                Distance buffer (m)
              </Label>
              <Input
                id="analysis-buffer"
                type="number"
                min={1}
                max={50000}
                value={bufferDist}
                onChange={(e) => setBufferDist(parseInt(e.target.value) || 0)}
                className="mt-1 h-9 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {OPERATIONS.map((op) => {
                const Icon = op.icon;
                return (
                  <Button
                    key={op.op}
                    variant="outline"
                    size="sm"
                    className="h-9 justify-start gap-1.5 text-xs"
                    disabled={!sourceLayer || (op.needsClip && !clipLayer)}
                    onClick={() => handleRun(op.op)}
                    title={op.desc}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{op.label}</span>
                  </Button>
                );
              })}
            </div>

            {/* Analysis history */}
            {analysisHistory.length > 0 && (
              <div className="mt-2">
                <Label className="text-[11px] text-muted-foreground">
                  Historique ({analysisHistory.length})
                </Label>
                <div className="mt-1 max-h-32 overflow-y-auto rounded-md border bg-muted/30 p-1.5 carto-scroll">
                  {analysisHistory.map((r) => (
                    <div key={r.id} className="text-[10px] py-0.5 text-muted-foreground">
                      <span className="font-mono text-emerald-700">[{r.kind}]</span>{" "}
                      {r.summary}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
