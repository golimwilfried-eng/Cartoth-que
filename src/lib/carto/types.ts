// ============================================================
// Types & constants for the Cartothèque Kankyo application
// ============================================================

export type BaseLayerKey = "osm" | "satellite" | "topo" | "dark";

export type ThematicLayerKey =
  | "admin"
  | "hydrologie"
  | "occupation_sol"
  | "routes"
  | "bati";

export type ExportFormat = "geojson" | "kml" | "gpx" | "csv";

export type LayerSource = "osm" | "import" | "draw" | "analysis";

export interface CartoLayer {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  geojson: GeoJSON.FeatureCollection;
  source: LayerSource;
  thematicKey?: ThematicLayerKey;
  /** number of features (cache for display) */
  featureCount: number;
  /** Optional style overrides (weight, opacity, dashArray, etc.) */
  style?: LayerStyle;
  /** Optional layer kind hint for specialized rendering */
  kind?: "default" | "hydrology" | "boundary" | "buffer" | "heatmap" | "annotation";
}

export interface LayerStyle {
  weight?: number;
  fillOpacity?: number;
  opacity?: number;
  dashArray?: string;
  /** Optional label property key to use for tooltip */
  labelKey?: string;
}

/** Drawing tool kind for the annotation system. */
export type AnnotationTool =
  | "none"
  | "marker"
  | "circle"
  | "text"
  | "freehand"
  | "boundary-polyline"
  | "boundary-polygon";

export interface Annotation {
  id: string;
  tool: AnnotationTool;
  text?: string;
  color: string;
  /** stored as GeoJSON Feature */
  feature: GeoJSON.Feature;
}

/** Hydrology classification buckets by Strahler order. */
export interface HydrologyStyle {
  /** map of stream order -> color */
  orderColors: Record<number, string>;
  /** base width for order 1 streams (px) */
  baseWidth: number;
  /** width increment per order */
  widthIncrement: number;
  /** show flow direction arrows */
  showArrows: boolean;
}

/** Image processing filters for satellite imagery. */
export type ImageFilter =
  | "none"
  | "ndvi"          // pseudo-NDVI from RGB tiles
  | "ndwi"          // normalized difference water index
  | "grayscale"
  | "contrast"
  | "invert"
  | "thermal";      // thermal-like color map

export interface ImageFilterConfig {
  filter: ImageFilter;
  intensity: number; // 0..1
  enabled: boolean;
}

export interface ZoneInfo {
  /** bbox = [south, west, north, east] */
  bbox: [number, number, number, number] | null;
  type: "rectangle" | "polygon" | null;
  /** raw lat/lng ring for the drawn zone (used for point-in-polygon filter) */
  ring: [number, number][] | null;
  /** approx area in m² */
  areaM2: number | null;
}

export interface PrintConfig {
  title: string;
  subtitle: string;
  author: string;
  source: string;
  northArrow: boolean;
  legend: boolean;
  scaleBar: boolean;
  coordinates: boolean;
  format: "a4-portrait" | "a4-landscape" | "a3-portrait" | "a3-landscape";
}

export const DEFAULT_PRINT_CONFIG: PrintConfig = {
  title: "",
  subtitle: "",
  author: "Kankyo Consulting",
  source: "© contributeurs OpenStreetMap",
  northArrow: true,
  legend: true,
  scaleBar: true,
  coordinates: true,
  format: "a4-landscape",
};

// Côte d'Ivoire — center on Bouaké area by default
export const DEFAULT_CENTER: [number, number] = [7.54, -5.55];
export const DEFAULT_ZOOM = 7;

export const PALETTE = [
  "#c0392b",
  "#2980b9",
  "#27ae60",
  "#d35400",
  "#8e44ad",
  "#16a085",
  "#2c3e50",
  "#f39c12",
  "#1abc9c",
  "#e84393",
];

export const BASE_LAYERS: Record<
  BaseLayerKey,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  osm: {
    label: "OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  },
  satellite: {
    label: "Satellite (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Esri World Imagery",
    maxZoom: 19,
  },
  topo: {
    label: "Topographique",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution:
      "&copy; OpenStreetMap contributors, SRTM | style: OpenTopoMap",
    maxZoom: 17,
  },
  dark: {
    label: "Sombre (CartoDB)",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    maxZoom: 19,
  },
};

export const THEMATIC_LAYERS: Record<
  ThematicLayerKey,
  { label: string; query: string }
> = {
  admin: {
    label: "Limites administratives",
    query:
      '(way["boundary"="administrative"]({{bbox}});relation["boundary"="administrative"]({{bbox}}););out geom;',
  },
  hydrologie: {
    label: "Hydrologie (cours d'eau, plans d'eau)",
    query:
      '(way["waterway"]({{bbox}});way["natural"="water"]({{bbox}});relation["natural"="water"]({{bbox}});way["natural"="wetland"]({{bbox}}););out geom;',
  },
  occupation_sol: {
    label: "Occupation du sol",
    query: '(way["landuse"]({{bbox}});way["natural"]({{bbox}}););out geom;',
  },
  routes: {
    label: "Routes",
    query: '(way["highway"]({{bbox}}););out geom;',
  },
  bati: {
    label: "Bâti",
    query:
      '(way["building"]({{bbox}});relation["building"]({{bbox}}););out geom;',
  },
};

/** Max bbox area in deg² to query Overpass (avoid timeouts) */
export const MAX_BBOX_AREA_DEG2 = 0.75;
