"use client";

import { type RefObject, useState, useEffect } from "react";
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
  classifyStreams,
  flowArrows,
  approxWatershed,
  classifyWaterBodies,
  drainageDensity,
  HYDRO_PALETTE,
} from "@/lib/carto/hydrology";
import { bufferFeatures } from "@/lib/carto/spatial-analysis";
import { formatArea, formatDistance } from "@/lib/carto/geojson-utils";
import { formatAreaSmart, formatLengthSmart } from "@/lib/carto/spatial-analysis";
import {
  useStoredDatasetsByKind,
  loadDatasetFromLibrary,
  type StoredDataset,
} from "@/hooks/use-data-library";
import {
  Droplets, Waves, GitBranch, Mountain, Activity,
  Database, Loader2, RefreshCw, Download,
} from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function HydrologyPanel({ managerRef }: Props) {
  const layers = useCartoStore((s) => s.layers);
  const zone = useCartoStore((s) => s.zone);
  const addLayer = useCartoStore((s) => s.addLayer);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const addAnalysisResult = useCartoStore((s) => s.addAnalysisResult);

  // Auto-detect stored hydrology datasets in the library
  const {
    datasets: storedHydroDatasets,
    loading: loadingStored,
    refresh: refreshStored,
  } = useStoredDatasetsByKind("hydrology");

  const [sourceLayerId, setSourceLayerId] = useState<string>("");
  const [bufferDist, setBufferDist] = useState<number>(200);
  const [showArrows, setShowArrows] = useState<boolean>(true);
  const [watershedBuffer, setWatershedBuffer] = useState<number>(500);
  const [loadingFromLib, setLoadingFromLib] = useState<string | null>(null);

  const hydroLayers = layers.filter(
    (l) => l.thematicKey === "hydrologie" || l.kind === "hydrology"
  );

  const sourceLayer = layers.find((l) => l.id === sourceLayerId) ?? hydroLayers[0];

  async function handleLoadFromLibrary(ds: StoredDataset) {
    setLoadingFromLib(ds.id);
    setStatus(`Chargement de « ${ds.name} » depuis la bibliothèque…`);
    try {
      const geojson = await loadDatasetFromLibrary(ds.id);
      if (!geojson || !geojson.features || geojson.features.length === 0) {
        pushToast("warning", "Dataset vide ou introuvable en base.");
        return;
      }
      addLayer({
        name: ds.name,
        geojson,
        source: "import",
        visible: true,
        featureCount: geojson.features.length,
        kind: "hydrology",
        thematicKey: "hydrologie",
      });
      pushToast(
        "success",
        `${geojson.features.length} entités hydrologiques chargées depuis la bibliothèque.`
      );
      setStatus(`${ds.name} chargé sur la carte.`);
    } catch (err) {
      pushToast("error", `Erreur : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingFromLib(null);
    }
  }

  function handleClassify() {
    if (!sourceLayer) {
      pushToast("warning", "Aucune couche hydrologique trouvée. Téléchargez d'abord la couche Hydrologie OSM.");
      return;
    }
    const classified = classifyStreams(sourceLayer.geojson);
    addLayer({
      name: `${sourceLayer.name} — classifiée Strahler`,
      geojson: classified,
      source: "analysis",
      visible: true,
      featureCount: classified.features.length,
      kind: "hydrology",
    });
    pushToast("success", `Classification Strahler appliquée à ${classified.features.length} cours d'eau.`);
    addAnalysisResult({
      id: `a${Date.now()}`,
      kind: "stats",
      inputLayerIds: [sourceLayer.id],
      summary: `Classification Strahler — ${classified.features.length} cours d'eau`,
      createdAt: Date.now(),
    });
  }

  function handleFlowArrows() {
    if (!sourceLayer) {
      pushToast("warning", "Aucune couche hydrologique trouvée.");
      return;
    }
    const classified = classifyStreams(sourceLayer.geojson);
    const arrows = flowArrows(classified, 500);
    if (arrows.features.length === 0) {
      pushToast("warning", "Aucune flèche générée. Vérifiez que la couche contient des LineString.");
      return;
    }
    addLayer({
      name: `${sourceLayer.name} — sens d'écoulement`,
      geojson: arrows,
      source: "analysis",
      visible: true,
      featureCount: arrows.features.length,
      kind: "hydrology",
    });
    pushToast("success", `${arrows.features.length} flèches de sens d'écoulement ajoutées.`);
  }

  function handleClassifyWater() {
    if (!sourceLayer) {
      pushToast("warning", "Aucune couche hydrologique trouvée.");
      return;
    }
    const classified = classifyWaterBodies(sourceLayer.geojson);
    const withClass = classified.features.filter((f) => f.properties?._class);
    if (withClass.length === 0) {
      pushToast("warning", "Aucun plan d'eau trouvé dans la couche.");
      return;
    }
    addLayer({
      name: `${sourceLayer.name} — plans d'eau classés`,
      geojson: classified,
      source: "analysis",
      visible: true,
      featureCount: withClass.length,
      kind: "hydrology",
    });
    const counts: Record<string, number> = {};
    withClass.forEach((f) => {
      const c = f.properties?._class as string;
      counts[c] = (counts[c] ?? 0) + 1;
    });
    const summary = Object.entries(counts)
      .map(([k, v]) => `${v} ${k}`)
      .join(", ");
    pushToast("success", `Plans d'eau classés : ${summary}.`);
  }

  function handleBuffer() {
    if (!sourceLayer) {
      pushToast("warning", "Aucune couche hydrologique trouvée.");
      return;
    }
    const buffers = bufferFeatures(sourceLayer.geojson, bufferDist);
    if (buffers.features.length === 0) {
      pushToast("warning", "Aucun buffer généré.");
      return;
    }
    addLayer({
      name: `${sourceLayer.name} — buffer ${bufferDist}m`,
      geojson: buffers,
      source: "analysis",
      visible: true,
      featureCount: buffers.features.length,
      kind: "buffer",
    });
    pushToast("success", `${buffers.features.length} zones tampons de ${bufferDist}m créées.`);
  }

  function handleWatershed() {
    if (!sourceLayer) {
      pushToast("warning", "Aucune couche hydrologique trouvée.");
      return;
    }
    const shed = approxWatershed(sourceLayer.geojson, watershedBuffer);
    if (shed.features.length === 0) {
      pushToast("warning", "Bassin versant approximatif vide.");
      return;
    }
    addLayer({
      name: `${sourceLayer.name} — bassin versant approx.`,
      geojson: shed,
      source: "analysis",
      visible: true,
      featureCount: shed.features.length,
      kind: "buffer",
    });
    pushToast("success", `Bassin versant approximatif créé (buffer ${watershedBuffer}m).`);
    pushToast("info", "Note : approximation heuristique. Pour un bassin réel, utilisez un MNT dans QGIS.");
  }

  function handleDrainageDensity() {
    if (!sourceLayer) {
      pushToast("warning", "Aucune couche hydrologique trouvée.");
      return;
    }
    if (!zone.areaM2) {
      pushToast("warning", "Définissez d'abord une zone d'étude.");
      return;
    }
    const dd = drainageDensity(sourceLayer.geojson, zone.areaM2);
    pushToast(
      "success",
      `Densité de drainage : ${dd.toFixed(2)} km/km² — interprétation : ${
        dd < 5 ? "faible" : dd < 15 ? "modérée" : "élevée"
      }.`
    );
    setStatus(`Densité de drainage : ${dd.toFixed(2)} km/km².`);
    addAnalysisResult({
      id: `a${Date.now()}`,
      kind: "stats",
      inputLayerIds: [sourceLayer.id],
      summary: `Densité de drainage = ${dd.toFixed(2)} km/km²`,
      createdAt: Date.now(),
    });
  }

  return (
    <Panel
      title="Module hydrologique"
      description="Classification Strahler, sens d'écoulement, bassins versants, densité de drainage."
      icon={<Droplets className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        <div>
          <Label htmlFor="hydro-source" className="text-[11px] text-muted-foreground">
            Couche source
          </Label>
          <Select
            value={sourceLayerId || hydroLayers[0]?.id || ""}
            onValueChange={setSourceLayerId}
          >
            <SelectTrigger id="hydro-source" className="mt-1 h-9 text-sm">
              <SelectValue placeholder={
                hydroLayers.length === 0
                  ? "Aucune couche hydrologique chargée"
                  : "Sélectionnez une couche"
              } />
            </SelectTrigger>
            <SelectContent>
              {hydroLayers.map((l) => (
                <SelectItem key={l.id} value={l.id} className="text-sm">
                  {l.name} ({l.featureCount})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Smart empty state: detect library datasets */}
          {hydroLayers.length === 0 && (
            <div className="mt-1.5 rounded-md border bg-muted/30 p-2">
              {loadingStored ? (
                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Recherche de données hydrologiques en bibliothèque…
                </p>
              ) : storedHydroDatasets.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    💾 {storedHydroDatasets.length} dataset(s) hydrologique(s) disponible(s) en bibliothèque :
                  </p>
                  {storedHydroDatasets.slice(0, 3).map((ds) => (
                    <div
                      key={ds.id}
                      className="flex items-center gap-1.5 rounded border bg-card px-1.5 py-1"
                    >
                      <Database className="h-3 w-3 shrink-0 text-emerald-600" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] font-medium" title={ds.name}>
                          {ds.name}
                        </p>
                        <p className="text-[9px] text-muted-foreground">
                          {ds.featureCount} ent. · {new Date(ds.downloadedAt).toLocaleDateString("fr-FR")}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 shrink-0 gap-1 px-1.5 text-[10px]"
                        disabled={loadingFromLib === ds.id}
                        onClick={() => handleLoadFromLibrary(ds)}
                      >
                        {loadingFromLib === ds.id ? (
                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        ) : (
                          <Download className="h-2.5 w-2.5" />
                        )}
                        Charger
                      </Button>
                    </div>
                  ))}
                  {storedHydroDatasets.length > 3 && (
                    <p className="text-[10px] text-muted-foreground">
                      + {storedHydroDatasets.length - 3} autre(s) — voir Bibliothèque de données
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    ⚠️ Aucune couche hydrologique chargée.
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Deux options : (1) dessinez une zone d'étude puis utilisez le panneau
                    « Couche thématique OSM » ci-dessus ; (2) téléchargez les données
                    hydrologiques d'un pays entier via la « Bibliothèque de données »
                    ci-dessous.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            disabled={!sourceLayer}
            onClick={handleClassify}
            title="Classifier les cours d'eau par ordre de Strahler"
          >
            <GitBranch className="h-3.5 w-3.5" />
            Strahler
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            disabled={!sourceLayer}
            onClick={handleFlowArrows}
            title="Ajouter des flèches de sens d'écoulement"
          >
            <Activity className="h-3.5 w-3.5" />
            Sens écoulement
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            disabled={!sourceLayer}
            onClick={handleClassifyWater}
            title="Classifier les plans d'eau par taille"
          >
            <Waves className="h-3.5 w-3.5" />
            Plans d'eau
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            disabled={!sourceLayer || !zone.areaM2}
            onClick={handleDrainageDensity}
            title="Calculer la densité de drainage (km/km²)"
          >
            <Activity className="h-3.5 w-3.5" />
            Densité drain.
          </Button>
        </div>

        <div className="rounded-md border bg-muted/30 p-2">
          <Label htmlFor="hydro-buffer" className="text-[11px] text-muted-foreground">
            Buffer cours d'eau (m)
          </Label>
          <div className="mt-1 flex items-center gap-2">
            <Input
              id="hydro-buffer"
              type="number"
              min={10}
              max={5000}
              value={bufferDist}
              onChange={(e) => setBufferDist(parseInt(e.target.value) || 0)}
              className="h-8 text-sm"
            />
            <Button
              variant="outline"
              size="sm"
              className="h-8 shrink-0 text-xs"
              disabled={!sourceLayer}
              onClick={handleBuffer}
            >
              Créer
            </Button>
          </div>
        </div>

        <div className="rounded-md border bg-muted/30 p-2">
          <Label htmlFor="hydro-watershed" className="text-[11px] text-muted-foreground">
            Bassin versant approx. — buffer (m)
          </Label>
          <div className="mt-1 flex items-center gap-2">
            <Input
              id="hydro-watershed"
              type="number"
              min={50}
              max={5000}
              value={watershedBuffer}
              onChange={(e) => setWatershedBuffer(parseInt(e.target.value) || 0)}
              className="h-8 text-sm"
            />
            <Button
              variant="outline"
              size="sm"
              className="h-8 shrink-0 text-xs"
              disabled={!sourceLayer}
              onClick={handleWatershed}
            >
              <Mountain className="h-3 w-3" />
            </Button>
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Heuristique : buffer autour des cours d'eau. Pour un bassin réel, utiliser un MNT.
          </p>
        </div>

        {/* Palette Strahler */}
        <div className="rounded-md border bg-muted/30 p-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            Palette Strahler (ordre 1 → 5)
          </p>
          <div className="mt-1.5 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((o) => (
              <div key={o} className="flex flex-col items-center">
                <div
                  className="h-2 w-8 rounded-sm"
                  style={{ background: (HYDRO_PALETTE as any)[o] }}
                />
                <span className="text-[9px] text-muted-foreground">O{o}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}
