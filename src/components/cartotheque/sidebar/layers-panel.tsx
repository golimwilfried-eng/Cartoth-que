"use client";

import { type RefObject, useState } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useCartoStore } from "@/lib/store/carto-store";
import { AttributeTable } from "../attribute-table";
import {
  geojsonToKml,
} from "@/lib/carto/kml";
import { geojsonToGpx } from "@/lib/carto/gpx";
import { geojsonToCsv } from "@/lib/carto/csv";
import { downloadBlob, safeFilename } from "@/lib/carto/download";
import {
  type ExportFormat,
  type CartoLayer,
} from "@/lib/carto/types";
import {
  Eye,
  EyeOff,
  Download,
  Trash2,
  Layers,
  Maximize,
  Inbox,
  Settings2,
  Table2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function LayersPanel({ managerRef }: Props) {
  const layers = useCartoStore((s) => s.layers);
  const exportFormat = useCartoStore((s) => s.exportFormat);
  const setExportFormat = useCartoStore((s) => s.setExportFormat);
  const toggleLayerVisibility = useCartoStore((s) => s.toggleLayerVisibility);
  const removeLayer = useCartoStore((s) => s.removeLayer);
  const setLayerColor = useCartoStore((s) => s.setLayerColor);
  const layerOpacity = useCartoStore((s) => s.layerOpacity);
  const setLayerOpacity = useCartoStore((s) => s.setLayerOpacity);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const [expandedLayer, setExpandedLayer] = useState<string | null>(null);
  const [attrTableLayerId, setAttrTableLayerId] = useState<string | null>(null);

  function exportLayer(layer: CartoLayer) {
    try {
      const base = safeFilename(layer.name);
      switch (exportFormat) {
        case "geojson":
          downloadBlob(
            JSON.stringify(layer.geojson, null, 2),
            `${base}.geojson`,
            "application/geo+json"
          );
          break;
        case "kml":
          downloadBlob(
            geojsonToKml(layer.geojson),
            `${base}.kml`,
            "application/vnd.google-earth.kml+xml"
          );
          break;
        case "gpx":
          downloadBlob(
            geojsonToGpx(layer.geojson),
            `${base}.gpx`,
            "application/gpx+xml"
          );
          break;
        case "csv":
          downloadBlob(
            geojsonToCsv(layer.geojson),
            `${base}.csv`,
            "text/csv;charset=utf-8"
          );
          break;
      }
      pushToast("success", `Export ${exportFormat.toUpperCase()} : ${layer.name}`);
      setStatus(`Export ${exportFormat.toUpperCase()} : ${layer.name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      pushToast("error", `Erreur export : ${msg}`);
    }
  }

  return (
    <Panel
      title="Couches chargées"
      description={`${layers.length} couche${layers.length > 1 ? "s" : ""} · export ${exportFormat.toUpperCase()}`}
      icon={<Layers className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        <div>
          <Label htmlFor="export-format" className="text-[11px] text-muted-foreground">
            Format d'export des données
          </Label>
          <Select
            value={exportFormat}
            onValueChange={(v) => setExportFormat(v as ExportFormat)}
          >
            <SelectTrigger id="export-format" className="mt-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="geojson" className="text-sm">GeoJSON (.geojson)</SelectItem>
              <SelectItem value="kml" className="text-sm">KML (.kml)</SelectItem>
              <SelectItem value="gpx" className="text-sm">GPX (.gpx)</SelectItem>
              <SelectItem value="csv" className="text-sm">CSV / WKT (.csv)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {layers.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed py-6 text-center">
            <Inbox className="h-6 w-6 text-muted-foreground/50" />
            <p className="text-[11px] text-muted-foreground">
              Aucune couche chargée.
            </p>
            <p className="px-4 text-[10px] text-muted-foreground/70">
              Dessinez une zone, téléchargez une couche OSM ou importez un fichier.
            </p>
          </div>
        ) : (
          <ScrollArea className="carto-scroll max-h-72">
            <div className="flex flex-col gap-1.5 pr-1">
              {layers.map((layer) => {
                const isExpanded = expandedLayer === layer.id;
                const opacity = layerOpacity[layer.id] ?? 1;
                return (
                <div
                  key={layer.id}
                  className="rounded-md border bg-background"
                >
                  <div className="flex items-center gap-2 px-2 py-1.5">
                  <button
                    onClick={() => toggleLayerVisibility(layer.id)}
                    className="shrink-0 rounded p-1 hover:bg-muted"
                    title={layer.visible ? "Masquer" : "Afficher"}
                  >
                    {layer.visible ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </button>
                  <input
                    type="color"
                    value={layer.color}
                    onChange={(e) =>
                      setLayerColor(layer.id, e.target.value)
                    }
                    className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                    title="Couleur"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-[11px] font-medium"
                      title={layer.name}
                    >
                      {layer.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {layer.featureCount} entité{layer.featureCount > 1 ? "s" : ""}
                      {" · "}
                      {layer.source === "osm" ? "OSM" : layer.source === "analysis" ? "Analyse" : "Import"}
                      {" · "}
                      <span className="font-mono">{Math.round(opacity * 100)}%</span>
                    </p>
                  </div>
                  <button
                    onClick={() => setExpandedLayer(isExpanded ? null : layer.id)}
                    className="shrink-0 rounded p-1 hover:bg-muted"
                    title="Réglages avancés"
                  >
                    <Settings2 className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                  </button>
                  <button
                    onClick={() => {
                      managerRef.current?.fitToLayer(layer.id);
                      setStatus(`Cadrage sur : ${layer.name}`);
                    }}
                    className="shrink-0 rounded p-1 hover:bg-muted"
                    title="Cadrer sur cette couche"
                  >
                    <Maximize className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setAttrTableLayerId(layer.id)}
                    className="shrink-0 rounded p-1 hover:bg-muted"
                    title="Table attributaire"
                  >
                    <Table2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => exportLayer(layer)}
                    className="shrink-0 rounded p-1 hover:bg-muted"
                    title={`Exporter en ${exportFormat.toUpperCase()}`}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => removeLayer(layer.id)}
                    className="shrink-0 rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    title="Supprimer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  </div>
                  {/* Expanded settings */}
                  {isExpanded && (
                    <div className="border-t bg-muted/30 px-2 py-2">
                      <div className="flex items-center justify-between mb-1">
                        <Label className="text-[10px] text-muted-foreground">
                          Opacité
                        </Label>
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {Math.round(opacity * 100)}%
                        </span>
                      </div>
                      <Slider
                        value={[Math.round(opacity * 100)]}
                        onValueChange={(v) => {
                          const newOpacity = v[0] / 100;
                          setLayerOpacity(layer.id, newOpacity);
                          // Apply to Leaflet layer via manager
                          const mgr = managerRef.current;
                          if (mgr) {
                            const leafletLayer = (mgr as any).layerMap?.get(layer.id);
                            if (leafletLayer) {
                              leafletLayer.setStyle({ opacity: newOpacity, fillOpacity: newOpacity * 0.18 });
                            }
                          }
                        }}
                        min={0}
                        max={100}
                        step={5}
                      />
                      <div className="mt-2 flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 flex-1 text-[10px]"
                          onClick={() => {
                            setLayerOpacity(layer.id, 1);
                            const mgr = managerRef.current;
                            if (mgr) {
                              const ll = (mgr as any).layerMap?.get(layer.id);
                              if (ll) ll.setStyle({ opacity: 1, fillOpacity: 0.18 });
                            }
                          }}
                        >
                          100%
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 flex-1 text-[10px]"
                          onClick={() => {
                            setLayerOpacity(layer.id, 0.5);
                            const mgr = managerRef.current;
                            if (mgr) {
                              const ll = (mgr as any).layerMap?.get(layer.id);
                              if (ll) ll.setStyle({ opacity: 0.5, fillOpacity: 0.09 });
                            }
                          }}
                        >
                          50%
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 flex-1 text-[10px]"
                          onClick={() => {
                            setLayerOpacity(layer.id, 0.25);
                            const mgr = managerRef.current;
                            if (mgr) {
                              const ll = (mgr as any).layerMap?.get(layer.id);
                              if (ll) ll.setStyle({ opacity: 0.25, fillOpacity: 0.045 });
                            }
                          }}
                        >
                          25%
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </div>
      {attrTableLayerId && (
        <AttributeTable
          managerRef={managerRef}
          open={!!attrTableLayerId}
          onOpenChange={(v) => !v && setAttrTableLayerId(null)}
          layerId={attrTableLayerId}
        />
      )}
    </Panel>
  );
}
