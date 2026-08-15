// ============================================================
// API route: download a dataset from OSM/Overpass and store it
// in the local database for offline reuse.
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  COUNTRY_CATALOG,
  DATASET_CATALOG,
  buildCountryOverpassQuery,
  splitBboxIntoTiles,
  bboxAreaDeg2,
  type DatasetKind,
} from "@/lib/carto/data-catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 900;

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchOverpassOnce(
  url: string,
  query: string,
  signal: AbortSignal
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "CartothequeKankyo/1.0",
      },
      body: "data=" + encodeURIComponent(query),
      signal,
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status} from ${url}` };
    }
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("xml") || ct.includes("html")) {
      const text = await res.text();
      const m = text.match(/Error[^<]*:\s*([^<]+)/i);
      return { ok: false, error: m ? m[1].trim() : "Overpass returned an XML error" };
    }
    const data = await res.json();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

interface OverpassElement {
  type: string;
  id: number;
  geometry?: { lat: number; lon: number }[];
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  members?: any[];
}

function osmToGeoJSON(osm: { elements: OverpassElement[] }): GeoJSON.FeatureCollection {
  const nodes = new Map<string, { lat: number; lon: number }>();
  const ways = new Map<string, OverpassElement>();
  const relations = new Map<string, OverpassElement>();

  for (const el of osm.elements) {
    if (el.type === "node") nodes.set(`${el.id}`, { lat: el.lat!, lon: el.lon! });
    else if (el.type === "way") ways.set(`${el.id}`, el);
    else if (el.type === "relation") relations.set(`${el.id}`, el);
  }

  const features: GeoJSON.Feature[] = [];

  for (const way of ways.values()) {
    if (!way.geometry || way.geometry.length === 0) continue;
    const coords = way.geometry.map((g) => [g.lon, g.lat] as [number, number]);
    const tags = way.tags || {};
    const isArea = coords.length > 3 && coords[0][0] === coords[coords.length - 1][0] && coords[0][1] === coords[coords.length - 1][1];
    if (isArea || tags.area === "yes") {
      features.push({ type: "Feature", properties: { ...tags, _osm_id: way.id, _osm_type: "way" }, geometry: { type: "Polygon", coordinates: [coords] } });
    } else {
      features.push({ type: "Feature", properties: { ...tags, _osm_id: way.id, _osm_type: "way" }, geometry: { type: "LineString", coordinates: coords } });
    }
  }

  for (const el of osm.elements) {
    if (el.type === "node" && el.tags && Object.keys(el.tags).length > 0) {
      features.push({ type: "Feature", properties: { ...el.tags, _osm_id: el.id, _osm_type: "node" }, geometry: { type: "Point", coordinates: [el.lon!, el.lat!] } });
    }
  }

  for (const rel of relations.values()) {
    if (!rel.members) continue;
    const outerMembers = rel.members.filter((m: any) => m.type === "way" && ways.has(`${m.ref}`));
    if (outerMembers.length === 0) continue;
    const polygons: number[][][] = [];
    for (const m of outerMembers) {
      const way = ways.get(`${m.ref}`);
      if (!way?.geometry) continue;
      const ring = way.geometry.map((g) => [g.lon, g.lat] as [number, number]);
      if (ring.length > 2) {
        if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) ring.push(ring[0]);
        polygons.push(ring);
      }
    }
    if (polygons.length > 0) {
      const isMulti = polygons.length > 1;
      features.push({
        type: "Feature",
        properties: { ...(rel.tags || {}), _osm_id: rel.id, _osm_type: "relation" },
        geometry: { type: isMulti ? "MultiPolygon" : "Polygon", coordinates: isMulti ? polygons.map((p) => [p]) : polygons[0] } as GeoJSON.Geometry,
      });
    }
  }

  return { type: "FeatureCollection", features };
}

export async function POST(req: NextRequest) {
  try {
    const db = getDb();
    const body = await req.json();
    const { countryIso3, kind } = body as { countryIso3: string; kind: DatasetKind };

    if (!countryIso3 || !kind) {
      return NextResponse.json({ error: "countryIso3 and kind are required" }, { status: 400 });
    }

    const country = COUNTRY_CATALOG.find((c) => c.iso3 === countryIso3);
    if (!country) return NextResponse.json({ error: `Pays inconnu : ${countryIso3}` }, { status: 400 });

    const catalog = DATASET_CATALOG.find((d) => d.kind === kind);
    if (!catalog) return NextResponse.json({ error: `Type inconnu : ${kind}` }, { status: 400 });

    if (!catalog.autoDownload) {
      return NextResponse.json({ error: `Dataset non auto-téléchargeable. Utilisez Geofabrik.`, externalUrl: catalog.sourceUrl }, { status: 400 });
    }

    // Delete existing dataset
    const existing = await db.dataset.findFirst({ where: { countryIso3, kind } });
    if (existing) await db.dataset.delete({ where: { id: existing.id } });

    // Ensure country exists
    await db.country.upsert({
      where: { iso3: country.iso3 },
      create: { iso3: country.iso3, iso2: country.iso2, name: country.name, nameEn: country.nameEn, bbox: JSON.stringify(country.bbox), region: country.region },
      update: { iso2: country.iso2, name: country.name, nameEn: country.nameEn, bbox: JSON.stringify(country.bbox), region: country.region },
    });

    // Split large countries into tiles
    const tiles = splitBboxIntoTiles(country.bbox, 6);
    const allElements: OverpassElement[] = [];
    const attempts: string[] = [];
    let tilesSucceeded = 0;
    let tilesFailed = 0;

    const isLargeCountry = tiles.length > 4;
    const tileTimeout = isLargeCountry ? 45_000 : 90_000;
    const maxRounds = isLargeCountry ? 1 : 2;

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const query = buildCountryOverpassQuery(tile, kind);
      let tileData: unknown = null;

      for (let round = 0; round < maxRounds && !tileData; round++) {
        for (const url of OVERPASS_ENDPOINTS) {
          if (tileData) break;
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), tileTimeout);
          try {
            const result = await fetchOverpassOnce(url, query, controller.signal);
            if (result.ok && result.data) tileData = result.data;
            else attempts.push(`Tile ${i + 1}/${tiles.length} ${url}: ${result.error}`);
          } finally { clearTimeout(timeout); }
        }
        if (!tileData && round < maxRounds - 1) await sleep(1000);
      }

      if (tileData) {
        const tileOsm = tileData as { elements: OverpassElement[] };
        allElements.push(...tileOsm.elements);
        tilesSucceeded++;
      } else tilesFailed++;
    }

    if (allElements.length === 0) {
      return NextResponse.json({ error: "Échec Overpass après toutes les tentatives.", details: attempts.slice(-10) }, { status: 502 });
    }

    // Deduplicate
    const seen = new Set<string>();
    const uniqueElements: OverpassElement[] = [];
    for (const el of allElements) {
      const key = `${el.type}:${el.id}`;
      if (!seen.has(key)) { seen.add(key); uniqueElements.push(el); }
    }

    const geojson = osmToGeoJSON({ elements: uniqueElements });

    if (geojson.features.length === 0) {
      return NextResponse.json({ error: `Aucune entité trouvée pour ${catalog.label} en ${country.name}.` }, { status: 404 });
    }

    // Compute bbox
    let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
    function walkCoords(coords: any) {
      if (typeof coords[0] === "number") {
        const [lon, lat] = coords;
        if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
        if (lon < minLng) minLng = lon; if (lon > maxLng) maxLng = lon;
      } else { for (const c of coords) walkCoords(c); }
    }
    for (const f of geojson.features) { if (f.geometry) walkCoords((f.geometry as any).coordinates); }
    const featBbox = isFinite(minLat) ? JSON.stringify([minLng, minLat, maxLng, maxLat]) : null;

    const geojsonStr = JSON.stringify(geojson);

    const dataset = await db.dataset.create({
      data: {
        name: `${catalog.label} — ${country.name}`,
        kind, source: catalog.source, sourceUrl: catalog.sourceUrl,
        countryIso3: country.iso3, featureCount: geojson.features.length,
        sizeBytes: Buffer.byteLength(geojsonStr, "utf8"), bbox: featBbox,
        geojson: geojsonStr, notes: `Téléchargé via Overpass API le ${new Date().toISOString().slice(0, 10)}`,
      },
    });

    return NextResponse.json({
      success: true,
      dataset: { id: dataset.id, name: dataset.name, kind: dataset.kind, countryIso3: dataset.countryIso3, featureCount: dataset.featureCount, sizeBytes: dataset.sizeBytes },
      tiles: { total: tiles.length, succeeded: tilesSucceeded, failed: tilesFailed },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur interne" }, { status: 500 });
  }
}
