// ============================================================
// Catalog of countries and free data sources
// ============================================================
// Each country has an ISO3 code, bbox, and a list of available
// datasets that can be downloaded from free/open sources.
// ============================================================

export interface CountryCatalogEntry {
  iso3: string;
  iso2: string;
  name: string;
  nameEn: string;
  region: string;
  bbox: [number, number, number, number]; // [west, south, east, north]
  geofabrikUrl?: string;
}

/**
 * Curated list of countries (focus on West Africa — Kankyo's primary
 * market — plus major francophone African countries and France).
 * Extendable via the "Add custom country" feature.
 */
export const COUNTRY_CATALOG: CountryCatalogEntry[] = [
  // --- Afrique de l'Ouest ---
  { iso3: "CIV", iso2: "CI", name: "Côte d'Ivoire", nameEn: "Ivory Coast", region: "Afrique de l'Ouest", bbox: [-8.6, 4.2, -2.5, 10.7] },
  { iso3: "BFA", iso2: "BF", name: "Burkina Faso", nameEn: "Burkina Faso", region: "Afrique de l'Ouest", bbox: [-5.5, 9.4, 2.4, 15.1] },
  { iso3: "MLI", iso2: "ML", name: "Mali", nameEn: "Mali", region: "Afrique de l'Ouest", bbox: [-12.2, 10.2, 4.3, 24.0] },
  { iso3: "SEN", iso2: "SN", name: "Sénégal", nameEn: "Senegal", region: "Afrique de l'Ouest", bbox: [-17.5, 12.3, -11.4, 16.7] },
  { iso3: "GHA", iso2: "GH", name: "Ghana", nameEn: "Ghana", region: "Afrique de l'Ouest", bbox: [-3.3, 4.7, 1.2, 11.2] },
  { iso3: "GIN", iso2: "GN", name: "Guinée", nameEn: "Guinea", region: "Afrique de l'Ouest", bbox: [-15.1, 7.2, -7.6, 12.7] },
  { iso3: "BEN", iso2: "BJ", name: "Bénin", nameEn: "Benin", region: "Afrique de l'Ouest", bbox: [0.8, 6.2, 3.9, 12.4] },
  { iso3: "TGO", iso2: "TG", name: "Togo", nameEn: "Togo", region: "Afrique de l'Ouest", bbox: [-0.1, 6.1, 1.8, 11.1] },
  { iso3: "NER", iso2: "NE", name: "Niger", nameEn: "Niger", region: "Afrique de l'Ouest", bbox: [0.2, 11.7, 16.0, 23.5] },
  { iso3: "MRT", iso2: "MR", name: "Mauritanie", nameEn: "Mauritania", region: "Afrique de l'Ouest", bbox: [-17.1, 14.7, -5.0, 27.3] },
  { iso3: "GMB", iso2: "GM", name: "Gambie", nameEn: "Gambia", region: "Afrique de l'Ouest", bbox: [-16.8, 13.1, -13.8, 13.8] },
  { iso3: "GNB", iso2: "GW", name: "Guinée-Bissau", nameEn: "Guinea-Bissau", region: "Afrique de l'Ouest", bbox: [-16.7, 10.7, -13.6, 12.7] },
  { iso3: "SLE", iso2: "SL", name: "Sierra Leone", nameEn: "Sierra Leone", region: "Afrique de l'Ouest", bbox: [-13.3, 6.8, -10.2, 10.0] },
  { iso3: "LBR", iso2: "LR", name: "Libéria", nameEn: "Liberia", region: "Afrique de l'Ouest", bbox: [-11.5, 4.3, -7.4, 8.5] },
  { iso3: "CPV", iso2: "CV", name: "Cap-Vert", nameEn: "Cape Verde", region: "Afrique de l'Ouest", bbox: [-25.4, 14.8, -22.6, 17.2] },

  // --- Afrique Centrale ---
  { iso3: "CMR", iso2: "CM", name: "Cameroun", nameEn: "Cameroon", region: "Afrique Centrale", bbox: [8.5, 1.7, 16.2, 13.1] },
  { iso3: "GAB", iso2: "GA", name: "Gabon", nameEn: "Gabon", region: "Afrique Centrale", bbox: [8.7, -3.9, 14.5, 2.3] },
  { iso3: "COG", iso2: "CG", name: "Congo", nameEn: "Republic of Congo", region: "Afrique Centrale", bbox: [11.2, -5.0, 18.6, 3.7] },
  { iso3: "COD", iso2: "CD", name: "RD Congo", nameEn: "DR Congo", region: "Afrique Centrale", bbox: [12.2, -13.5, 31.3, 5.4] },
  { iso3: "TCD", iso2: "TD", name: "Tchad", nameEn: "Chad", region: "Afrique Centrale", bbox: [13.5, 7.4, 24.0, 23.5] },
  { iso3: "CAF", iso2: "CF", name: "Centrafrique", nameEn: "Central African Republic", region: "Afrique Centrale", bbox: [14.4, 2.2, 27.5, 11.0] },

  // --- Autres pays francophones ---
  { iso3: "MAR", iso2: "MA", name: "Maroc", nameEn: "Morocco", region: "Afrique du Nord", bbox: [-13.2, 21.3, -1.0, 35.9] },
  { iso3: "DZA", iso2: "DZ", name: "Algérie", nameEn: "Algeria", region: "Afrique du Nord", bbox: [-8.7, 18.9, 12.0, 37.3] },
  { iso3: "TUN", iso2: "TN", name: "Tunisie", nameEn: "Tunisia", region: "Afrique du Nord", bbox: [7.5, 30.2, 11.6, 37.6] },
  { iso3: "MDG", iso2: "MG", name: "Madagascar", nameEn: "Madagascar", region: "Océan Indien", bbox: [43.2, -25.6, 50.5, -12.0] },

  // --- Europe ---
  { iso3: "FRA", iso2: "FR", name: "France", nameEn: "France", region: "Europe", bbox: [-5.1, 41.3, 9.6, 51.1] },
  { iso3: "BEL", iso2: "BE", name: "Belgique", nameEn: "Belgium", region: "Europe", bbox: [2.5, 49.5, 6.4, 51.5] },
  { iso3: "CHE", iso2: "CH", name: "Suisse", nameEn: "Switzerland", region: "Europe", bbox: [5.9, 45.8, 10.5, 47.8] },
  { iso3: "LUX", iso2: "LU", name: "Luxembourg", nameEn: "Luxembourg", region: "Europe", bbox: [5.7, 49.4, 6.5, 50.2] },
];

export type DatasetKind =
  | "admin_boundaries"
  | "hydrology"
  | "roads"
  | "buildings"
  | "land_use"
  | "protected_areas"
  | "elevation"
  | "population"
  | "climate";

export type DatasetSource =
  | "osm"
  | "gadm"
  | "gaul"
  | "naturalearth"
  | "geofabrik"
  | "custom_import";

export interface DatasetCatalogEntry {
  kind: DatasetKind;
  label: string;
  description: string;
  source: DatasetSource;
  sourceUrl: string;
  /** Approximate size (MB) for the typical country */
  approxSizeMB: number;
  /** Whether this dataset is auto-downloadable from the app */
  autoDownload: boolean;
}

/**
 * Catalog of available datasets per country.
 * All sources here are free / open data.
 */
export const DATASET_CATALOG: DatasetCatalogEntry[] = [
  {
    kind: "admin_boundaries",
    label: "Limites administratives",
    description: "Frontières nationales, régions, départements, communes. Source : OpenStreetMap (boundary=administrative).",
    source: "osm",
    sourceUrl: "https://overpass-api.de/api/interpreter",
    approxSizeMB: 2,
    autoDownload: true,
  },
  {
    kind: "hydrology",
    label: "Hydrologie",
    description: "Cours d'eau, plans d'eau, zones humides. Source : OpenStreetMap (waterway, natural=water).",
    source: "osm",
    sourceUrl: "https://overpass-api.de/api/interpreter",
    approxSizeMB: 3,
    autoDownload: true,
  },
  {
    kind: "roads",
    label: "Réseau routier",
    description: "Toutes classes de routes. Pour un pays entier, téléchargez le shapefile Geofabrik puis importez-le.",
    source: "osm",
    sourceUrl: "https://overpass-api.de/api/interpreter",
    approxSizeMB: 15,
    autoDownload: false,
  },
  {
    kind: "buildings",
    label: "Bâti",
    description: "Empreintes des bâtiments. Pour un pays entier, téléchargez le shapefile Geofabrik puis importez-le.",
    source: "osm",
    sourceUrl: "https://overpass-api.de/api/interpreter",
    approxSizeMB: 30,
    autoDownload: false,
  },
  {
    kind: "land_use",
    label: "Occupation du sol",
    description: "Forêts, cultures, zones urbanisées. Pour un pays entier, téléchargez le shapefile Geofabrik puis importez-le.",
    source: "osm",
    sourceUrl: "https://overpass-api.de/api/interpreter",
    approxSizeMB: 25,
    autoDownload: false,
  },
  {
    kind: "protected_areas",
    label: "Aires protégées",
    description: "Parcs nationaux, réserves. Pour un pays entier, téléchargez le shapefile Geofabrik puis importez-le.",
    source: "osm",
    sourceUrl: "https://overpass-api.de/api/interpreter",
    approxSizeMB: 5,
    autoDownload: false,
  },
  {
    kind: "elevation",
    label: "Modèle Numérique de Terrain (MNT)",
    description: "Données d'élévation SRTM 30m. Format raster .tif. À traiter dans QGIS.",
    source: "geofabrik",
    sourceUrl: "https://dwtkns.com/srtm30m/",
    approxSizeMB: 50,
    autoDownload: false,
  },
  {
    kind: "population",
    label: "Densité de population (WorldPop)",
    description: "Grilles de population WorldPop 100m. Format raster .tif. À traiter dans QGIS.",
    source: "geofabrik",
    sourceUrl: "https://www.worldpop.org/",
    approxSizeMB: 30,
    autoDownload: false,
  },
  {
    kind: "climate",
    label: "Données climatiques (WorldClim)",
    description: "Températures, précipitations WorldClim v2.1. Format raster .tif. À traiter dans QGIS.",
    source: "geofabrik",
    sourceUrl: "https://www.worldclim.org/",
    approxSizeMB: 100,
    autoDownload: false,
  },
];

/** Build an Overpass query for a country bbox + dataset kind. */
export function buildCountryOverpassQuery(
  bbox: [number, number, number, number],
  kind: DatasetKind
): string {
  const [w, s, e, n] = bbox;
  const bboxStr = `${s},${w},${n},${e}`;
  let query = "";
  switch (kind) {
    case "admin_boundaries":
      query = `(way["boundary"="administrative"](${bboxStr});relation["boundary"="administrative"](${bboxStr}););out geom;`;
      break;
    case "hydrology":
      query = `(way["waterway"](${bboxStr});way["natural"="water"](${bboxStr});relation["natural"="water"](${bboxStr});way["natural"="wetland"](${bboxStr}););out geom;`;
      break;
    case "roads":
      query = `(way["highway"](${bboxStr}););out geom;`;
      break;
    case "buildings":
      query = `(way["building"](${bboxStr});relation["building"](${bboxStr}););out geom;`;
      break;
    case "land_use":
      query = `(way["landuse"](${bboxStr});way["natural"](${bboxStr}););out geom;`;
      break;
    case "protected_areas":
      query = `(way["boundary"="protected_area"](${bboxStr});relation["boundary"="protected_area"](${bboxStr});way["leisure"="nature_reserve"](${bboxStr}););out geom;`;
      break;
    default:
      throw new Error(`Kind ${kind} not auto-downloadable`);
  }
  return `[out:json][timeout:300];${query}`;
}

/** Get catalog entry by kind. */
export function getDatasetCatalogEntry(kind: DatasetKind): DatasetCatalogEntry | undefined {
  return DATASET_CATALOG.find((d) => d.kind === kind);
}

/** Get country by ISO3. */
export function getCountryByIso3(iso3: string): CountryCatalogEntry | undefined {
  return COUNTRY_CATALOG.find((c) => c.iso3 === iso3);
}

/**
 * Get the Geofabrik shapefile download URL for a country.
 * Geofabrik uses slugified English country names.
 */
export function getGeofabrikUrl(iso3: string): string | null {
  const country = getCountryByIso3(iso3);
  if (!country) return null;

  // Check if geofabrikUrl is explicitly set
  if (country.geofabrikUrl) return country.geofabrikUrl;

  // Generate URL from English name (slugified)
  const continent = country.region.includes("Europe") ? "europe" : "africa";
  const slug = country.nameEn
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
  return `https://download.geofabrik.de/${continent}/${slug}-latest-free.shp.zip`;
}

/**
 * Split a large bbox into smaller tiles to avoid Overpass timeouts.
 */
export function splitBboxIntoTiles(
  bbox: [number, number, number, number],
  maxAreaDeg2: number = 6
): [number, number, number, number][] {
  const [w, s, e, n] = bbox;
  const width = e - w;
  const height = n - s;
  const area = width * height;
  if (area <= maxAreaDeg2) return [bbox];
  const tilesX = Math.max(1, Math.ceil(width / Math.sqrt(maxAreaDeg2)));
  const tilesY = Math.max(1, Math.ceil(height / Math.sqrt(maxAreaDeg2)));
  const tileW = width / tilesX;
  const tileH = height / tilesY;
  const tiles: [number, number, number, number][] = [];
  for (let y = 0; y < tilesY; y++) {
    for (let x = 0; x < tilesX; x++) {
      tiles.push([w + x * tileW, s + y * tileH, w + (x + 1) * tileW, s + (y + 1) * tileH]);
    }
  }
  return tiles;
}

export function bboxAreaDeg2(bbox: [number, number, number, number]): number {
  const [w, s, e, n] = bbox;
  return Math.abs(e - w) * Math.abs(n - s);
}
