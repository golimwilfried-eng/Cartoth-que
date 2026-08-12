"use client";

import { useState } from "react";
import { useCartoStore } from "@/lib/store/carto-store";
import { SearchPanel } from "./search-panel";
import { BaseLayerPanel } from "./base-layer-panel";
import { ZonePanel } from "./zone-panel";
import { OverpassPanel } from "./overpass-panel";
import { DataLibraryPanel } from "./data-library-panel";
import { ImportPanel } from "./import-panel";
import { MeasurePanel } from "./measure-panel";
import { NavigationPanel } from "./navigation-panel";
import { AnnotationsPanel } from "./annotations-panel";
import { HydrologyPanel } from "./hydrology-panel";
import { ImageProcessingPanel } from "./image-processing-panel";
import { AnalysisPanel } from "./analysis-panel";
import { DemPanel } from "./dem-panel";
import { SymbologyPanel } from "./symbology-panel";
import { LabelingPanel } from "./labeling-panel";
import { LayersPanel } from "./layers-panel";
import { ExportIntegrationPanel } from "./export-integration-panel";
import { PrintPanel } from "./print-panel";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Map, Sparkles, Search, Projector, FolderOpen, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RefObject } from "react";

interface SidebarProps {
  managerRef: RefObject<any>;
  mobileFilter?: string[];
}

interface PanelDef {
  id: string;
  title: string;
  keywords: string[];
  el: React.ReactNode;
}

export function Sidebar({ managerRef, mobileFilter }: SidebarProps) {
  const status = useCartoStore((s) => s.status);
  const layerCount = useCartoStore((s) => s.layers.length);
  const simpleMode = useCartoStore((s) => s.simpleMode);
  const [searchQuery, setSearchQuery] = useState("");

  const allPanels: PanelDef[] = [
    { id: "search", title: "Recherche de lieu", keywords: ["recherche", "lieu", "geocodage", "nominatim", "ville", "commune", "search", "find"], el: <SearchPanel managerRef={managerRef} /> },
    { id: "base-layer", title: "Fond de carte", keywords: ["fond", "carte", "osm", "satellite", "topo", "dark", "base", "layer"], el: <BaseLayerPanel /> },
    { id: "navigation", title: "Navigation & favoris", keywords: ["navigation", "favoris", "coordonnees", "goto", "position", "bookmark", "abidjan"], el: <NavigationPanel managerRef={managerRef} /> },
    { id: "zone", title: "Zone d'étude", keywords: ["zone", "etude", "rectangle", "polygone", "dessin", "bbox", "surface", "area"], el: <ZonePanel managerRef={managerRef} /> },
    { id: "overpass", title: "Couche thématique OSM", keywords: ["overpass", "osm", "thematique", "telecharger", "download", "admin", "hydro", "routes", "bati"], el: <OverpassPanel managerRef={managerRef} /> },
    { id: "data-library", title: "Bibliothèque de données", keywords: ["bibliotheque", "donnees", "pays", "country", "geofabrik", "shapefile", "library", "data"], el: <DataLibraryPanel managerRef={managerRef} /> },
    { id: "import", title: "Importer un fichier", keywords: ["import", "fichier", "geojson", "kml", "shapefile", "shp", "upload"], el: <ImportPanel managerRef={managerRef} /> },
    { id: "measure", title: "Mesures", keywords: ["mesure", "distance", "regle", "ruler", "measure", "km", "longueur"], el: <MeasurePanel managerRef={managerRef} /> },
    { id: "annotations", title: "Annotations & tracé", keywords: ["annotation", "trace", "marqueur", "cercle", "texte", "freehand", "ligne", "polygone"], el: <AnnotationsPanel managerRef={managerRef} /> },
    { id: "hydrology", title: "Module hydrologique", keywords: ["hydrologie", "strahler", "ecoulement", "bassin", "drainage", "eau", "river", "water"], el: <HydrologyPanel managerRef={managerRef} /> },
    { id: "image", title: "Traitement d'imagerie", keywords: ["image", "ndvi", "ndwi", "filtre", "thermal", "satellite", "grayscale"], el: <ImageProcessingPanel managerRef={managerRef} /> },
    { id: "analysis", title: "Analyse spatiale", keywords: ["analyse", "buffer", "intersect", "dissolve", "voronoi", "convex", "hull", "centroid", "spatial"], el: <AnalysisPanel managerRef={managerRef} /> },
    { id: "dem", title: "Modèle Numérique de Terrain", keywords: ["mnt", "dem", "elevation", "contour", "pente", "slope", "hillshade", "ombrage", "terrain"], el: <DemPanel managerRef={managerRef} /> },
    { id: "symbology", title: "Symbologie avancée", keywords: ["symbologie", "couleur", "categorise", "gradue", "heatmap", "palette", "style"], el: <SymbologyPanel managerRef={managerRef} /> },
    { id: "labeling", title: "Étiquetage", keywords: ["etiquette", "label", "texte", "nom", "affichage"], el: <LabelingPanel managerRef={managerRef} /> },
    { id: "layers", title: "Couches chargées", keywords: ["couche", "layer", "visibilite", "opacite", "transparence", "export", "table", "attributaire"], el: <LayersPanel managerRef={managerRef} /> },
    { id: "export", title: "Export & Intégration SIG", keywords: ["export", "qgis", "sig", "grass", "arcgis", "python"], el: <ExportIntegrationPanel managerRef={managerRef} /> },
    { id: "print", title: "Carte pour rapport", keywords: ["impression", "rapport", "pdf", "a4", "a3", "legende", "titre", "print"], el: <PrintPanel managerRef={managerRef} /> },
  ];

  const simpleModePanels = ["search", "base-layer", "zone", "data-library", "layers", "symbology", "labeling", "print"];

  // Filter panels by search query
  const searchFilteredPanels = (() => {
    if (!searchQuery.trim()) return null;
    const q = searchQuery.toLowerCase().trim();
    return allPanels.filter((p) =>
      p.title.toLowerCase().includes(q) ||
      p.keywords.some((k) => k.includes(q))
    );
  })();

  const visiblePanels = mobileFilter
    ? allPanels.filter((p) => mobileFilter.includes(p.id))
    : searchFilteredPanels
    ? searchFilteredPanels
    : simpleMode
    ? allPanels.filter((p) => simpleModePanels.includes(p.id))
    : allPanels;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b px-4 py-3 shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-700 text-white">
            <Map className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold leading-tight">Cartothèque</h2>
            <p className="text-[11px] text-muted-foreground leading-tight">Cartes pour rapports d'étude</p>
          </div>
          <Badge variant="secondary" className="ml-auto text-[10px]">{layerCount} couche{layerCount > 1 ? "s" : ""}</Badge>
        </div>
        {simpleMode && !mobileFilter && (
          <div className="mt-2 flex items-center gap-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 px-2 py-1">
            <Sparkles className="h-3 w-3 text-emerald-600" />
            <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">Mode simple actif</span>
          </div>
        )}
      </div>

      {/* Universal search */}
      {!mobileFilter && (
        <div className="border-b px-3 py-2 shrink-0">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Rechercher un outil… (ex: buffer, étiquette, MNT)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 pr-7 text-xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            )}
          </div>
          {searchFilteredPanels && (
            <p className="mt-1 text-[10px] text-muted-foreground">
              {searchFilteredPanels.length} panneau{searchFilteredPanels.length > 1 ? "x" : ""} trouvé{searchFilteredPanels.length > 1 ? "s" : ""}
            </p>
          )}
        </div>
      )}

      {/* Scrollable content */}
      <ScrollArea className="carto-scroll flex-1 min-h-0">
        <div className="flex flex-col gap-4 p-3">
          {visiblePanels.map((p) => (
            <div key={p.id}>{p.el}</div>
          ))}
          {visiblePanels.length === 0 && searchQuery && (
            <div className="py-8 text-center text-xs text-muted-foreground">
              <Search className="mx-auto h-6 w-6 mb-2 opacity-30" />
              Aucun panneau trouvé pour « {searchQuery} »
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Status bar */}
      <div className="border-t bg-muted/40 px-3 py-2 shrink-0">
        <p className="text-[11px] leading-snug text-muted-foreground">{status}</p>
      </div>
    </div>
  );
}
