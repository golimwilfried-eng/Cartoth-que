"use client";

import { type RefObject, useState, useMemo } from "react";
import { useCartoStore } from "@/lib/store/carto-store";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Search, ChevronLeft, ChevronRight, MapPin, Filter } from "lucide-react";
import { downloadBlob, safeFilename } from "@/lib/carto/download";
import { geojsonToCsv } from "@/lib/carto/csv";

interface Props {
  managerRef: RefObject<any>;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  layerId: string;
}

const PAGE_SIZE = 50;

export function AttributeTable({ managerRef, open, onOpenChange, layerId }: Props) {
  const layers = useCartoStore((s) => s.layers);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [filterColumn, setFilterColumn] = useState<string>("all");

  const layer = layers.find((l) => l.id === layerId);

  const allKeys = useMemo(() => {
    if (!layer) return [];
    const keys = new Set<string>();
    for (const f of layer.geojson.features) {
      if (f.properties) for (const k of Object.keys(f.properties)) keys.add(k);
    }
    return Array.from(keys).sort();
  }, [layer]);

  const filteredFeatures = useMemo(() => {
    if (!layer) return [];
    let features = layer.geojson.features;
    if (search.trim()) {
      const q = search.toLowerCase();
      features = features.filter((f) => {
        if (!f.properties) return false;
        if (filterColumn === "all") return Object.values(f.properties).some((v) => String(v).toLowerCase().includes(q));
        const val = f.properties[filterColumn];
        return val !== undefined && String(val).toLowerCase().includes(q);
      });
    }
    return features;
  }, [layer, search, filterColumn]);

  const paginatedFeatures = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredFeatures.slice(start, start + PAGE_SIZE);
  }, [filteredFeatures, page]);

  const totalPages = Math.ceil(filteredFeatures.length / PAGE_SIZE);
  if (!layer) return null;

  function handleZoomToFeature(feature: GeoJSON.Feature, index: number) {
    const mgr = managerRef.current;
    if (!mgr) return;
    const leafletLayer = (mgr as any).layerMap?.get(layerId);
    if (!leafletLayer) return;
    const subLayers = leafletLayer.getLayers();
    const realIndex = page * PAGE_SIZE + index;
    // On retrouve la sous-couche Leaflet correspondant réellement à `feature`
    // (par référence), plutôt que de supposer que sa position dans la liste
    // FILTRÉE correspond à sa position dans `subLayers`, qui lui n'est jamais
    // filtré — une recherche active aurait sinon désynchronisé les deux
    // listes et fait zoomer/surligner la mauvaise entité.
    const l = subLayers.find((sl: any) => sl.feature === feature);
    if (l) {
      if (l.getBounds) mgr.map.fitBounds(l.getBounds(), { maxZoom: 16 });
      else if (l.getLatLng) mgr.map.setView(l.getLatLng(), 16);
      if (l.setStyle) {
        l.setStyle({ color: "#fbbf24", weight: 4, fillOpacity: 0.5 });
        setTimeout(() => { if (l.setStyle) l.setStyle({ color: layer?.color, weight: 2, fillOpacity: 0.18 }); }, 2000);
      }
      if (l.openPopup) l.openPopup();
    }
    setStatus(`Zoom sur l'entité ${realIndex + 1}.`);
  }

  function handleExportCsv() {
    if (!layer) return;
    const csv = geojsonToCsv({ type: "FeatureCollection", features: filteredFeatures });
    downloadBlob(csv, `${safeFilename(layer.name)}_attributs.csv`, "text/csv;charset=utf-8");
    pushToast("success", `${filteredFeatures.length} entités exportées en CSV.`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4" />
            Table attributaire — {layer.name}
            <span className="text-xs font-normal text-muted-foreground ml-2">{filteredFeatures.length} entité(s)</span>
          </DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2 pb-2 border-b">
          <div className="flex items-center gap-1.5 flex-1">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <Input type="text" placeholder="Rechercher…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className="h-7 text-xs flex-1 max-w-xs" />
            <Select value={filterColumn} onValueChange={(v) => { setFilterColumn(v); setPage(0); }}>
              <SelectTrigger className="h-7 w-40 text-xs"><SelectValue placeholder="Colonne" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">Toutes colonnes</SelectItem>
                {allKeys.map((k) => <SelectItem key={k} value={k} className="text-xs">{k}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={handleExportCsv}><Download className="h-3 w-3" />Export CSV</Button>
        </div>
        <ScrollArea className="flex-1 min-h-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-10 text-xs">#</TableHead>
                <TableHead className="w-20 text-xs">Géom.</TableHead>
                {allKeys.map((k) => <TableHead key={k} className="text-xs whitespace-nowrap">{k}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedFeatures.map((f, i) => {
                const realIndex = page * PAGE_SIZE + i;
                const geomType = f.geometry?.type || "?";
                return (
                  <TableRow key={realIndex} className="hover:bg-muted/30 cursor-pointer text-xs" onClick={() => handleZoomToFeature(f, i)}>
                    <TableCell className="font-mono text-muted-foreground">{realIndex + 1}</TableCell>
                    <TableCell><span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono">{geomType === "Point" ? "PT" : geomType === "LineString" ? "LI" : geomType === "Polygon" ? "PO" : geomType.slice(0, 2)}</span></TableCell>
                    {allKeys.map((k) => (
                      <TableCell key={k} className="max-w-48 truncate" title={String(f.properties?.[k] ?? "")}>
                        {f.properties?.[k] !== undefined && f.properties?.[k] !== null ? String(f.properties[k]) : <span className="text-muted-foreground/40">—</span>}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {filteredFeatures.length === 0 && (
            <div className="py-8 text-center text-xs text-muted-foreground"><Filter className="mx-auto h-6 w-6 mb-2 opacity-40" />Aucune entité trouvée pour « {search} »</div>
          )}
        </ScrollArea>
        <div className="flex items-center justify-between pt-2 border-t">
          <span className="text-[11px] text-muted-foreground">Page {page + 1} / {totalPages || 1} · {filteredFeatures.length} entité(s)</span>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" className="h-7 text-xs" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft className="h-3 w-3" />Préc.</Button>
            <Button variant="outline" size="sm" className="h-7 text-xs" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>Suiv.<ChevronRight className="h-3 w-3" /></Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
