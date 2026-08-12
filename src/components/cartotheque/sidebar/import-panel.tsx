"use client";

import { type RefObject, useRef, useState } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { useCartoStore } from "@/lib/store/carto-store";
import { kmlToGeoJSON } from "@/lib/carto/kml";
import { safeFetchJson } from "@/lib/carto/safe-fetch";
import { Upload, FileJson, FileText, FileBox, Loader2, Info } from "lucide-react";

interface Props { managerRef: RefObject<any>; }

export function ImportPanel({ managerRef }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const shpInputRef = useRef<HTMLInputElement>(null);
  const addLayer = useCartoStore((s) => s.addLayer);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const [shpConverting, setShpConverting] = useState(false);

  async function handleFile(file: File) {
    const isKml = file.name.toLowerCase().endsWith(".kml");
    const isJson = file.name.toLowerCase().endsWith(".geojson") || file.name.toLowerCase().endsWith(".json");
    if (!isKml && !isJson) { pushToast("error", "Format non supporté. Utilisez .geojson, .json, .kml ou .shp."); return; }
    try {
      const text = await file.text();
      let geojson: GeoJSON.FeatureCollection;
      if (isKml) { geojson = kmlToGeoJSON(text); }
      else {
        const parsed = JSON.parse(text);
        if (parsed.type === "FeatureCollection") geojson = parsed;
        else if (parsed.type === "Feature") geojson = { type: "FeatureCollection", features: [parsed] };
        else if (parsed.type && ["Point","LineString","Polygon","MultiPoint","MultiLineString","MultiPolygon"].includes(parsed.type))
          geojson = { type: "FeatureCollection", features: [{ type: "Feature", geometry: parsed, properties: {} }] };
        else throw new Error("Structure JSON non reconnue.");
      }
      if (!geojson.features || geojson.features.length === 0) { pushToast("warning", "Fichier vide."); return; }
      const id = addLayer({ name: file.name, geojson, source: "import", visible: true, featureCount: geojson.features.length });
      setTimeout(() => managerRef.current?.fitToLayer(id), 100);
      pushToast("success", `${geojson.features.length} entités importées depuis ${file.name}.`);
    } catch (err) { pushToast("error", `Erreur : ${err instanceof Error ? err.message : String(err)}`); }
  }

  async function handleShpFiles(files: FileList) {
    const shpFile = Array.from(files).find((f) => f.name.toLowerCase().endsWith(".shp"));
    const dbfFile = Array.from(files).find((f) => f.name.toLowerCase().endsWith(".dbf"));
    const prjFile = Array.from(files).find((f) => f.name.toLowerCase().endsWith(".prj"));
    if (!shpFile) { pushToast("error", "Aucun fichier .shp trouvé."); return; }
    setShpConverting(true);
    pushToast("info", "Conversion du shapefile en cours…");
    try {
      const formData = new FormData();
      formData.append("shp", shpFile);
      if (dbfFile) formData.append("dbf", dbfFile);
      if (prjFile) formData.append("prj", prjFile);
      const result = await safeFetchJson<{ geojson: GeoJSON.FeatureCollection; featureCount: number }>("/api/shp-to-geojson", { method: "POST", body: formData });
      if (!result.ok || !result.data) throw new Error(result.error || "Échec conversion");
      const geojson = result.data.geojson;
      if (!geojson.features || geojson.features.length === 0) { pushToast("warning", "Shapefile vide."); return; }
      const layerName = shpFile.name.replace(/\.shp$/i, "");
      const id = addLayer({ name: layerName, geojson, source: "import", visible: true, featureCount: geojson.features.length });
      setTimeout(() => managerRef.current?.fitToLayer(id), 100);
      pushToast("success", `${geojson.features.length} entités importées depuis ${shpFile.name}.`);
    } catch (err) { pushToast("error", `Erreur shapefile : ${err instanceof Error ? err.message : String(err)}`); }
    finally { setShpConverting(false); }
  }

  return (
    <Panel title="Importer un fichier" description="GeoJSON, KML ou Shapefile (.shp + .dbf + .prj)" icon={<Upload className="h-3.5 w-3.5" />}>
      <input ref={inputRef} type="file" accept=".geojson,.json,.kml" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
      <input ref={shpInputRef} type="file" accept=".shp,.dbf,.prj,.shx" multiple className="hidden" onChange={(e) => { if (e.target.files && e.target.files.length > 0) handleShpFiles(e.target.files); e.target.value = ""; }} />
      <div className="flex flex-col gap-2">
        <Button variant="outline" size="sm" className="h-9 w-full gap-1.5" onClick={() => inputRef.current?.click()}>
          <Upload className="h-3.5 w-3.5" /> GeoJSON / KML
        </Button>
        <Button variant="default" size="sm" className="h-9 w-full gap-1.5" disabled={shpConverting} onClick={() => shpInputRef.current?.click()}>
          {shpConverting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileBox className="h-3.5 w-3.5" />}
          {shpConverting ? "Conversion…" : "Shapefile (.shp)"}
        </Button>
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><FileJson className="h-3 w-3" /> GeoJSON</span>
          <span className="flex items-center gap-1"><FileText className="h-3 w-3" /> KML</span>
          <span className="flex items-center gap-1"><FileBox className="h-3 w-3" /> SHP</span>
        </div>
        <div className="rounded-md bg-blue-50 p-2 dark:bg-blue-950/40">
          <p className="text-[10px] leading-snug text-blue-700 dark:text-blue-300">
            <Info className="mr-1 inline h-2.5 w-2.5" />
            Pour les shapefiles Geofabrik : décompressez le .zip, puis sélectionnez .shp, .dbf et .prj ensemble.
          </p>
        </div>
      </div>
    </Panel>
  );
}
