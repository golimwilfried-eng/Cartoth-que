"use client";

import { type RefObject } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import {
  THEMATIC_LAYERS, type ThematicLayerKey,
} from "@/lib/carto/types";
import { bboxArea } from "@/lib/carto/geojson-utils";
const MAX_BBOX_AREA_DEG2 = 0.75; // local constant
import { safeFetchJson } from "@/lib/carto/safe-fetch";
import { Download, Loader2, Database } from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function OverpassPanel({ managerRef }: Props) {
  const selectedThematic = useCartoStore((s) => s.selectedThematic);
  const setSelectedThematic = useCartoStore((s) => s.setSelectedThematic);
  const zone = useCartoStore((s) => s.zone);
  const filterByPolygon = useCartoStore((s) => s.filterByPolygon);
  const isLoading = useCartoStore((s) => s.isLoadingOverpass);
  const setLoading = useCartoStore((s) => s.setLoadingOverpass);
  const addLayer = useCartoStore((s) => s.addLayer);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);

  const canDownload =
    !!zone.bbox &&
    !isLoading &&
    bboxArea(zone.bbox as [number, number, number, number]) <=
      MAX_BBOX_AREA_DEG2;

  async function handleDownload() {
    if (!zone.bbox || !managerRef.current) return;
    const bbox = zone.bbox as [number, number, number, number];
    if (bboxArea(bbox) > MAX_BBOX_AREA_DEG2) {
      pushToast(
        "warning",
        `Zone trop vaste (${bboxArea(bbox).toFixed(2)} deg²). Réduisez l'emprise.`
      );
      return;
    }

    setLoading(true);
    setStatus(
      `Interrogation d'OpenStreetMap (Overpass API) pour « ${
        THEMATIC_LAYERS[selectedThematic].label
      } »…`
    );
    pushToast("info", "Téléchargement des données OSM en cours…");

    try {
      const result = await safeFetchJson<unknown>("/api/overpass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bbox, thematic: selectedThematic }),
      });
      if (!result.ok) {
        throw new Error(result.error || `HTTP ${result.status} — Overpass indisponible.`);
      }
      const osmJson = result.data!;
      const geojson = managerRef.current.processOsmData(
        osmJson,
        filterByPolygon && zone.type === "polygon"
      );

      if (!geojson.features || geojson.features.length === 0) {
        pushToast(
          "warning",
          "Aucune entité trouvée pour cette couche sur cette emprise."
        );
        setStatus("Aucune entité trouvée.");
        return;
      }

      addLayer({
        name: THEMATIC_LAYERS[selectedThematic].label,
        geojson,
        source: "osm",
        thematicKey: selectedThematic,
        visible: true,
        featureCount: geojson.features.length,
      });

      pushToast(
        "success",
        `${geojson.features.length} entités ajoutées : ${
          THEMATIC_LAYERS[selectedThematic].label
        }.`
      );
      setStatus(
        `${geojson.features.length} entités ajoutées : ${
          THEMATIC_LAYERS[selectedThematic].label
        }.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      pushToast("error", `Erreur : ${msg}`);
      setStatus(`Erreur : ${msg}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Panel
      title="Couche thématique OSM"
      description="Téléchargez des données OpenStreetMap pour la zone d'étude."
      icon={<Database className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        <div>
          <Label htmlFor="thematic" className="text-[11px] text-muted-foreground">
            Thématique
          </Label>
          <Select
            value={selectedThematic}
            onValueChange={(v) => setSelectedThematic(v as ThematicLayerKey)}
          >
            <SelectTrigger id="thematic" className="mt-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(THEMATIC_LAYERS) as ThematicLayerKey[]).map((k) => (
                <SelectItem key={k} value={k} className="text-sm">
                  {THEMATIC_LAYERS[k].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          onClick={handleDownload}
          disabled={!canDownload}
          className="h-9 gap-1.5"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {isLoading ? "Téléchargement…" : "Télécharger la couche"}
        </Button>

        {!zone.bbox && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400">
            ⚠️ Dessinez d'abord une zone d'étude.
          </p>
        )}
        {zone.bbox &&
          bboxArea(zone.bbox as [number, number, number, number]) >
            MAX_BBOX_AREA_DEG2 && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              ⚠️ Zone trop vaste pour Overpass (max {MAX_BBOX_AREA_DEG2} deg²).
              Réduisez l'emprise.
            </p>
          )}
      </div>
    </Panel>
  );
}
