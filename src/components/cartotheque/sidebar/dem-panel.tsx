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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCartoStore } from "@/lib/store/carto-store";
import type { ElevationGrid } from "@/lib/carto/dem";
import {
  gridToGeoJSON,
  contoursToGeoJSON,
  generateContours,
  computeSlopeAspect,
  gridStats,
  elevationColor,
} from "@/lib/carto/dem";
import {
  Mountain,
  Loader2,
  Download,
  TrendingUp,
  Compass,
  Sun,
  Layers3,
  Activity,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { downloadBlob } from "@/lib/carto/download";

interface Props {
  managerRef: RefObject<any>;
}

type DemView = "grid" | "contours" | "slope" | "hillshade";

export function DemPanel({ managerRef }: Props) {
  const zone = useCartoStore((s) => s.zone);
  const addLayer = useCartoStore((s) => s.addLayer);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);

  const [loading, setLoading] = useState(false);
  const [grid, setGrid] = useState<ElevationGrid | null>(null);
  const [resolution, setResolution] = useState<number>(8);
  const [contourInterval, setContourInterval] = useState<number>(50);
  const [view, setView] = useState<DemView>("grid");
  const [importFile, setImportFile] = useState<File | null>(null);

  // Manual bbox input (defaults to zone bbox if available)
  const [manualBbox, setManualBbox] = useState<string>("");

  async function handleFetchDem() {
    let bbox: [number, number, number, number];

    // Use manual bbox if provided, otherwise use zone bbox
    if (manualBbox.trim()) {
      const parts = manualBbox.split(",").map((s) => parseFloat(s.trim()));
      if (parts.length !== 4 || parts.some((p) => !isFinite(p))) {
        pushToast("warning", "Format bbox invalide. Utilisez : ouest, sud, est, nord");
        return;
      }
      bbox = parts as [number, number, number, number];
    } else if (zone.bbox) {
      // zone.bbox = [south, west, north, east] → convert to [west, south, east, north]
      bbox = [zone.bbox[1], zone.bbox[0], zone.bbox[3], zone.bbox[2]];
    } else {
      pushToast(
        "warning",
        "Dessinez d'abord une zone d'étude ou saisissez une bbox manuelle."
      );
      return;
    }

    setLoading(true);
    setStatus(`Téléchargement du MNT pour la zone ${bbox.join(", ")}…`);
    pushToast("info", `Téléchargement MNT en cours (résolution ${resolution}x${resolution})…`);

    try {
      const res = await fetch("/api/dem/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bbox, resolution }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setGrid(data.grid);
      const stats = gridStats(data.grid);
      pushToast(
        "success",
        `MNT téléchargé : ${data.grid.rows}x${data.grid.cols} cellules, altitudes ${stats.minElevation}m - ${stats.maxElevation}m.`
      );
      setStatus(`MNT chargé — ${stats.minElevation}m à ${stats.maxElevation}m d'altitude.`);
    } catch (err) {
      pushToast("error", `Erreur MNT : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  }

  function handleDisplayOnMap() {
    if (!grid) {
      pushToast("warning", "Aucun MNT chargé.");
      return;
    }

    const stats = gridStats(grid);

    if (view === "grid") {
      // Display elevation grid as colored polygons
      const geojson = gridToGeoJSON(grid);
      // Add color property to each feature
      for (const f of geojson.features) {
        const elev = (f.properties as any).elevation;
        (f.properties as any).color = elevationColor(elev, stats.minElevation, stats.maxElevation);
      }
      addLayer({
        name: `MNT — Grille d'élévation (${grid.rows}x${grid.cols})`,
        geojson,
        source: "analysis",
        visible: true,
        featureCount: geojson.features.length,
        kind: "heatmap",
      });
      pushToast("success", `${geojson.features.length} cellules d'élévation affichées sur la carte.`);
    } else if (view === "contours") {
      const contours = generateContours(grid, contourInterval);
      if (contours.length === 0) {
        pushToast("warning", "Aucune courbe de niveau générée. Essayez un intervalle plus petit.");
        return;
      }
      const geojson = contoursToGeoJSON(contours);
      addLayer({
        name: `MNT — Courbes de niveau (intervalle ${contourInterval}m)`,
        geojson,
        source: "analysis",
        visible: true,
        featureCount: geojson.features.length,
        kind: "default",
      });
      pushToast("success", `${contours.length} courbes de niveau affichées.`);
    } else if (view === "slope" || view === "hillshade") {
      const sa = computeSlopeAspect(grid);
      const values = view === "slope" ? sa.slope : sa.hillshade;
      const min = view === "slope" ? 0 : 0;
      const max = view === "slope" ? 90 : 255;

      // Convert to GeoJSON polygons
      const features: GeoJSON.Feature[] = [];
      for (let r = 1; r < grid.rows - 1; r++) {
        for (let c = 1; c < grid.cols - 1; c++) {
          const val = values[r][c];
          const w = grid.originLng + c * grid.cellSizeLng;
          const e2 = grid.originLng + (c + 1) * grid.cellSizeLng;
          const n = grid.originLat - r * grid.cellSizeLat;
          const s = grid.originLat - (r + 1) * grid.cellSizeLat;
          features.push({
            type: "Feature",
            properties: {
              value: Math.round(val),
              intensity: (val - min) / (max - min),
            },
            geometry: {
              type: "Polygon",
              coordinates: [[[w, n], [e2, n], [e2, s], [w, s], [w, n]]],
            },
          });
        }
      }
      addLayer({
        name: `MNT — ${view === "slope" ? "Pente (degrés)" : "Ombrage"}`,
        geojson: { type: "FeatureCollection", features },
        source: "analysis",
        visible: true,
        featureCount: features.length,
        kind: "heatmap",
      });
      pushToast("success", `${features.length} cellules de ${view === "slope" ? "pente" : "ombrage"} affichées.`);
    }
  }

  function handleExportDem() {
    if (!grid) {
      pushToast("warning", "Aucun MNT à exporter.");
      return;
    }
    const geojson = gridToGeoJSON(grid);
    downloadBlob(
      JSON.stringify(geojson, null, 2),
      `mnt_${grid.bbox.join("_")}.geojson`,
      "application/geo+json"
    );
    pushToast("success", "MNT exporté en GeoJSON.");
  }

  async function handleImportDem() {
    if (!importFile) {
      pushToast("warning", "Choisissez d'abord un fichier GeoJSON.");
      return;
    }
    try {
      const text = await importFile.text();
      const geojson = JSON.parse(text);
      if (!geojson.features || !Array.isArray(geojson.features)) {
        pushToast("error", "Fichier GeoJSON invalide.");
        return;
      }
      // Check if features have elevation property
      const hasElevation = geojson.features.some(
        (f: any) => f.properties && (f.properties.elevation !== undefined || f.properties.elevation !== null)
      );
      if (!hasElevation) {
        pushToast("warning", "Le fichier ne contient pas de propriété 'elevation'. Import quand même.");
      }
      addLayer({
        name: `MNT importé — ${importFile.name}`,
        geojson,
        source: "import",
        visible: true,
        featureCount: geojson.features.length,
        kind: "heatmap",
      });
      pushToast("success", `${geojson.features.length} cellules MNT importées.`);
      setImportFile(null);
    } catch (err) {
      pushToast("error", `Erreur import : ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const stats = grid ? gridStats(grid) : null;

  return (
    <Panel
      title="Modèle Numérique de Terrain (MNT)"
      description="Téléchargez et analysez les élévations (source : Open-Meteo / SRTM)."
      icon={<Mountain className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        {/* Resolution selector */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="dem-res" className="text-[11px] text-muted-foreground">
              Résolution (points par axe)
            </Label>
            <Select value={String(resolution)} onValueChange={(v) => setResolution(parseInt(v))}>
              <SelectTrigger id="dem-res" className="mt-1 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5" className="text-xs">5x5 (rapide)</SelectItem>
                <SelectItem value="8" className="text-xs">8x8 (recommandé)</SelectItem>
                <SelectItem value="10" className="text-xs">10x10 (max)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="dem-contour" className="text-[11px] text-muted-foreground">
              Intervalle courbes (m)
            </Label>
            <Input
              id="dem-contour"
              type="number"
              min={10}
              max={500}
              value={contourInterval}
              onChange={(e) => setContourInterval(parseInt(e.target.value) || 50)}
              className="mt-1 h-8 text-xs"
            />
          </div>
        </div>

        {/* Manual bbox */}
        <div>
          <Label htmlFor="dem-bbox" className="text-[11px] text-muted-foreground">
            BBox manuel (ouest, sud, est, nord) — optionnel
          </Label>
          <Input
            id="dem-bbox"
            value={manualBbox}
            onChange={(e) => setManualBbox(e.target.value)}
            placeholder={zone.bbox ? `Zone d'étude: ${zone.bbox[1].toFixed(3)}, ${zone.bbox[0].toFixed(3)}, ${zone.bbox[3].toFixed(3)}, ${zone.bbox[2].toFixed(3)}` : "Ex : -5.7, 9.4, -5.5, 9.6"}
            className="mt-1 h-8 text-xs font-mono"
          />
        </div>

        {/* Fetch button */}
        <Button
          size="sm"
          className="h-9 gap-1.5 text-xs"
          disabled={loading || (!zone.bbox && !manualBbox.trim())}
          onClick={handleFetchDem}
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {loading ? "Téléchargement…" : "Télécharger le MNT"}
        </Button>

        {!zone.bbox && !manualBbox.trim() && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400">
            ⚠️ Dessinez une zone d'étude ou saisissez une bbox manuelle.
          </p>
        )}

        {/* Stats display */}
        {grid && stats && (
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[11px] font-medium text-muted-foreground mb-1">
              Statistiques d'élévation
            </p>
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              <div>
                <span className="text-muted-foreground">Min :</span>{" "}
                <span className="font-mono font-semibold">{stats.minElevation}m</span>
              </div>
              <div>
                <span className="text-muted-foreground">Max :</span>{" "}
                <span className="font-mono font-semibold">{stats.maxElevation}m</span>
              </div>
              <div>
                <span className="text-muted-foreground">Moy :</span>{" "}
                <span className="font-mono font-semibold">{stats.meanElevation}m</span>
              </div>
              <div>
                <span className="text-muted-foreground">Amplitude :</span>{" "}
                <span className="font-mono font-semibold">{stats.elevationRange}m</span>
              </div>
            </div>
          </div>
        )}

        {/* Visualization tabs */}
        {grid && (
          <div>
            <Label className="text-[11px] font-medium text-muted-foreground">
              Visualisation
            </Label>
            <Tabs value={view} onValueChange={(v) => setView(v as DemView)} className="mt-1">
              <TabsList className="grid w-full grid-cols-4 h-8">
                <TabsTrigger value="grid" className="text-[10px] px-1">
                  <Mountain className="h-3 w-3 mr-0.5" />
                  Élévation
                </TabsTrigger>
                <TabsTrigger value="contours" className="text-[10px] px-1">
                  <TrendingUp className="h-3 w-3 mr-0.5" />
                  Courbes
                </TabsTrigger>
                <TabsTrigger value="slope" className="text-[10px] px-1">
                  <Activity className="h-3 w-3 mr-0.5" />
                  Pente
                </TabsTrigger>
                <TabsTrigger value="hillshade" className="text-[10px] px-1">
                  <Sun className="h-3 w-3 mr-0.5" />
                  Ombrage
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <Button
                size="sm"
                variant="default"
                className="h-8 gap-1.5 text-xs"
                onClick={handleDisplayOnMap}
              >
                <Layers3 className="h-3.5 w-3.5" />
                Afficher sur carte
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-xs"
                onClick={handleExportDem}
              >
                <Download className="h-3.5 w-3.5" />
                Exporter GeoJSON
              </Button>
            </div>
          </div>
        )}

        {/* Import custom DEM */}
        <div className="rounded-md border border-dashed p-2">
          <p className="text-[11px] font-medium text-muted-foreground mb-1">
            Importer un MNT personnalisé (GeoJSON avec propriété `elevation`)
          </p>
          <div className="flex items-center gap-1.5">
            <Input
              type="file"
              accept=".geojson,.json"
              onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8 shrink-0 gap-1 text-xs"
              disabled={!importFile}
              onClick={handleImportDem}
            >
              <Upload className="h-3 w-3" />
              Importer
            </Button>
          </div>
        </div>

        {/* Info note */}
        <div className="rounded-md bg-blue-50 p-2 dark:bg-blue-950/40">
          <p className="text-[10px] leading-snug text-blue-700 dark:text-blue-300">
            💡 Source : Open-Meteo Elevation API (basée sur SRTM 30m). Maximum 100 points par requête. Pour des analyses avancées (bassin versant réel, accumulation de flux), exportez le MNT en GeoJSON et ouvrez-le dans QGIS avec le plugin SAGA ou GRASS.
          </p>
        </div>
      </div>
    </Panel>
  );
}
