// ============================================================
// Overpass API integration — proxy through Next.js API route
// to avoid CORS issues and add a stable timeout/retry layer.
// ============================================================

import { THEMATIC_LAYERS, MAX_BBOX_AREA_DEG2, type ThematicLayerKey } from "./types";
import { bboxArea } from "./geojson-utils";

export interface OverpassOptions {
  bbox: [number, number, number, number];
  thematic: ThematicLayerKey;
  signal?: AbortSignal;
}

export interface OverpassResult {
  geojson: GeoJSON.FeatureCollection;
  count: number;
  truncated: boolean;
}

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

/**
 * Server-side fetch helper. Tries multiple endpoints in order.
 * Returns a parsed OSM JSON (not yet converted to GeoJSON).
 */
export async function fetchOverpassRaw(
  query: string,
  signal?: AbortSignal
): Promise<unknown> {
  let lastErr: unknown;
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(query),
        signal,
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status} from ${url}`);
        continue;
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    `Échec de la requête Overpass après ${OVERPASS_ENDPOINTS.length} tentatives. ` +
      (lastErr instanceof Error ? lastErr.message : "")
  );
}

/**
 * Validate that a bbox is small enough to safely query Overpass.
 */
export function validateBbox(
  bbox: [number, number, number, number]
): { ok: boolean; reason?: string } {
  const area = bboxArea(bbox);
  if (area > MAX_BBOX_AREA_DEG2) {
    return {
      ok: false,
      reason: `Zone trop vaste (${area.toFixed(2)} deg² > ${MAX_BBOX_AREA_DEG2} deg²). Réduisez l'emprise.`,
    };
  }
  return { ok: true };
}

export function buildOverpassQuery(
  bbox: [number, number, number, number],
  thematic: ThematicLayerKey
): string {
  const tpl = THEMATIC_LAYERS[thematic].query;
  const bboxStr = bbox.join(",");
  const ql = tpl.split("{{bbox}}").join(bboxStr);
  return `[out:json][timeout:60];${ql}`;
}
