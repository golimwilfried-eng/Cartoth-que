"use client";

import { type RefObject, useState } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import { formatArea, bboxArea } from "@/lib/carto/geojson-utils";
const MAX_BBOX_AREA_DEG2 = 0.75; // local constant to avoid Turbopack cache issue
import { THEMATIC_LAYERS, type ThematicLayerKey } from "@/lib/carto/types";
// MAX_BBOX imported on line 16
import { safeFetchJson } from "@/lib/carto/safe-fetch";
import { Square, Pentagon, Trash2, Maximize, Download, Loader2 } from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function ZonePanel({ managerRef }: Props) {
  const zone = useCartoStore((s) => s.zone);
  const filterByPolygon = useCartoStore((s) => s.filterByPolygon);
  const setFilterByPolygon = useCartoStore((s) => s.setFilterByPolygon);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const addLayer = useCartoStore((s) => s.addLayer);

  const [downloadingZone, setDownloadingZone] = useState(false);
  const [zoneThematic, setZoneThematic] = useState<ThematicLayerKey>("hydrologie");

  const hasZone = !!zone.bbox;
  const isPolygon = zone.type === "polygon";
  const zoneAreaDeg2 = zone.bbox ? bboxArea(zone.bbox) : 0;
  const zoneTooLarge = zoneAreaDeg2 > MAX_BBOX_AREA_DEG2;

  async function handleDownloadZone() {
    if (!zone.bbox) {
      pushToast("warning", "Dessinez d'abord une zone d'étude.");
      return;
    }
    if (zoneTooLarge) {
      pushToast("warning", `Zone trop vaste (${zoneAreaDeg2.toFixed(2)} deg²). Maximum ${MAX_BBOX_AREA_DEG2} deg².`);
      return;
    }

    setDownloadingZone(true);
    setStatus(`Téléchargement de « ${THEMATIC_LAYERS[zoneThematic].label} » pour la zone dessinée…`);
    pushToast("info", `Téléchargement via Overpass pour la zone (${formatArea(zone.areaM2 || 0)})…`);

    try {
      // zone.bbox = [south, west, north, east] → convert to [west, south, east, north]
      const bbox = [zone.bbox![1], zone.bbox![0], zone.bbox![3], zone.bbox![2]] as [number, number, number, number];
      const result = await safeFetchJson<unknown>("/api/overpass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bbox, thematic: zoneThematic }),
      });

      if (!result.ok) {
        throw new Error(result.error || `HTTP ${result.status}`);
      }

      const osmJson = result.data!;
      const geojson = managerRef.current?.processOsmData(
        osmJson,
        filterByPolygon && zone.type === "polygon"
      );

      if (!geojson?.features || geojson.features.length === 0) {
        pushToast("warning", "Aucune entité trouvée pour cette zone.");
        return;
      }

      addLayer({
        name: `${THEMATIC_LAYERS[zoneThematic].label} — Zone d'étude`,
        geojson,
        source: "osm",
        visible: true,
        featureCount: geojson.features.length,
        thematicKey: zoneThematic,
        kind: zoneThematic === "hydrologie" ? "hydrology" : "default",
      });

      pushToast("success", `${geojson.features.length} entités téléchargées pour la zone.`);
      setStatus(`${geojson.features.length} entités ajoutées pour la zone d'étude.`);
    } catch (err) {
      pushToast("error", `Erreur : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setDownloadingZone(false);
    }
  }

  return (
    <Panel
      title="Zone d'étude"
      description="Dessinez une emprise à l'aide des outils Leaflet Draw (en haut à gauche de la carte)."
      icon={<Square className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-dashed p-2 text-center">
            <Square className="mx-auto h-4 w-4 text-emerald-600" />
            <p className="mt-1 text-[11px] font-medium">Rectangle</p>
            <p className="text-[10px] text-muted-foreground">2 points diagonaux</p>
          </div>
          <div className="rounded-md border border-dashed p-2 text-center">
            <Pentagon className="mx-auto h-4 w-4 text-emerald-600" />
            <p className="mt-1 text-[11px] font-medium">Polygone</p>
            <p className="text-[10px] text-muted-foreground">Forme libre</p>
          </div>
        </div>

        {hasZone && (
          <div className="rounded-md bg-emerald-50 p-2 dark:bg-emerald-950/40">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Zone active</span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {zone.areaM2 != null ? formatArea(zone.areaM2) : "—"}
              </span>
            </div>
            {zone.bbox && (
              <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                bbox: [{zone.bbox.map((n) => n.toFixed(3)).join(", ")}]
              </p>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <Checkbox
            id="filter-polygon"
            checked={filterByPolygon}
            disabled={!isPolygon}
            onCheckedChange={(v) => setFilterByPolygon(v === true)}
          />
          <Label
            htmlFor="filter-polygon"
            className={`text-[11px] leading-snug ${isPolygon ? "text-foreground" : "text-muted-foreground/60"}`}
          >
            Filtrer strictement les entités OSM à l'intérieur du polygone (sinon : emprise rectangulaire)
          </Label>
        </div>

        {/* Download by zone */}
        {hasZone && !zoneTooLarge && (
          <div className="rounded-md border bg-muted/30 p-2">
            <Label className="text-[11px] font-medium">Télécharger pour cette zone</Label>
            <div className="mt-1 flex gap-1.5">
              <Select value={zoneThematic} onValueChange={(v) => setZoneThematic(v as ThematicLayerKey)}>
                <SelectTrigger className="h-8 text-xs flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(THEMATIC_LAYERS) as ThematicLayerKey[]).map((k) => (
                    <SelectItem key={k} value={k} className="text-xs">{THEMATIC_LAYERS[k].label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                className="h-8 shrink-0 gap-1 text-xs"
                disabled={downloadingZone}
                onClick={handleDownloadZone}
              >
                {downloadingZone ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {downloadingZone ? "…" : "OK"}
              </Button>
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Plus rapide que le téléchargement par pays entier.
            </p>
          </div>
        )}

        {zoneTooLarge && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400">
            ⚠️ Zone trop vaste ({zoneAreaDeg2.toFixed(2)} deg²). Réduisez l'emprise.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            disabled={!hasZone}
            onClick={() => {
              managerRef.current?.fitToZone();
              setStatus("Cadrage ajusté sur la zone d'étude.");
            }}
          >
            <Maximize className="h-3.5 w-3.5" />
            Cadrer
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            disabled={!hasZone}
            onClick={() => {
              managerRef.current?.clearZone();
              pushToast("info", "Zone d'étude effacée.");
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
