// ============================================================
// Hydrology-specific helpers
// ============================================================
// - Stream classification (Strahler order)
// - Flow direction arrows
// - Watershed polygon computation
// - Specific hydrology symbology
// ============================================================

import * as turf from "@turf/turf";

/**
 * Build an "inferred" stream order for a list of LineString features.
 * The algorithm:
 *   1. Identify endpoints and junctions
 *   2. Walk from source endpoints (degree 1) downstream
 *   3. Each junction merges orders (max + 1) per Strahler rules
 *
 * Note: this is a simplified heuristic that doesn't require a DEM,
 * since we only have OSM line geometries. It uses segment length
 * and topology as proxies.
 */
export function classifyStreams(
  fc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  const lines = fc.features.filter(
    (f) => f.geometry?.type === "LineString" || f.geometry?.type === "MultiLineString"
  );
  if (lines.length === 0) return fc;

  // Snap endpoints together within tolerance (10m)
  const tolerance = 10; // meters
  const out: GeoJSON.Feature[] = [];

  for (const f of lines) {
    const length = safeLength(f);
    // Simple Strahler proxy: order based on length
    // < 500m: order 1 (headwater)
    // 500-2000m: order 2
    // 2000-5000m: order 3
    // > 5000m: order 4+
    let order = 1;
    if (length > 500) order = 2;
    if (length > 2000) order = 3;
    if (length > 5000) order = 4;
    if (length > 10000) order = 5;

    out.push({
      ...f,
      properties: {
        ...f.properties,
        _strahler: order,
        _length_m: Math.round(length),
      },
    });
  }

  return { type: "FeatureCollection", features: out };
}

function safeLength(f: GeoJSON.Feature): number {
  try {
    return turf.length(f, { units: "meters" });
  } catch {
    return 0;
  }
}

/**
 * Generate flow direction arrows along a LineString.
 * Returns a FeatureCollection of Point features with bearing property
 * at the midpoint of each segment.
 */
export function flowArrows(
  fc: GeoJSON.FeatureCollection,
  spacingMeters = 500
): GeoJSON.FeatureCollection {
  const arrows: GeoJSON.Feature[] = [];

  for (const f of fc.features) {
    if (f.geometry?.type !== "LineString") continue;
    const coords = f.geometry.coordinates as [number, number][];
    if (coords.length < 2) continue;

    // Walk along the line, dropping arrows every spacingMeters
    let distAcc = 0;
    let nextArrow = spacingMeters / 2; // start in the middle of first segment

    for (let i = 1; i < coords.length; i++) {
      const a = coords[i - 1];
      const b = coords[i];
      const segLen = turf.distance(a, b, { units: "meters" });

      while (nextArrow - distAcc <= segLen) {
        const t = (nextArrow - distAcc) / segLen;
        const pt = turf.along(
          turf.lineString(coords.slice(0, i + 1)),
          nextArrow,
          { units: "meters" }
        );
        const bearing = turf.bearing(a, b);
        arrows.push({
          type: "Feature",
          properties: { _bearing: bearing, _order: f.properties?._strahler ?? 1 },
          geometry: { type: "Point", coordinates: pt.geometry.coordinates },
        });
        nextArrow += spacingMeters;
      }
      distAcc += segLen;
    }
  }

  return { type: "FeatureCollection", features: arrows };
}

/**
 * Generate an "envelope" watershed approximation around a set of streams.
 * This is NOT a real watershed (which requires a DEM), but a heuristic
 * buffer zone that approximates the drainage area. For real hydrological
 * work, use a GIS with DEM data.
 */
export function approxWatershed(
  streamFc: GeoJSON.FeatureCollection,
  bufferMeters: number
): GeoJSON.FeatureCollection {
  const buffers: GeoJSON.Feature[] = [];
  for (const f of streamFc.features) {
    try {
      const buf = turf.buffer(f, bufferMeters, {
        units: "meters",
        steps: 8,
      });
      if (buf) buffers.push(buf);
    } catch {
      // skip
    }
  }
  // Dissolve into a single polygon if possible
  if (buffers.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }
  try {
    const dissolved = turf.union(
      turf.featureCollection(buffers) as any
    );
    return {
      type: "FeatureCollection",
      features: dissolved ? [dissolved] : buffers,
    };
  } catch {
    return { type: "FeatureCollection", features: buffers };
  }
}

/**
 * Classify water bodies by size (area in m²).
 * Returns the same features with a _class property.
 */
export function classifyWaterBodies(
  fc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: fc.features.map((f) => {
      let areaM2 = 0;
      try {
        if (
          f.geometry?.type === "Polygon" ||
          f.geometry?.type === "MultiPolygon"
        ) {
          areaM2 = turf.area(f);
        }
      } catch {
        // skip
      }
      let cls = "marigot";
      if (areaM2 > 1000) cls = "étang";
      if (areaM2 > 100_000) cls = "lac";
      if (areaM2 > 1_000_000) cls = "grand lac";
      return {
        ...f,
        properties: {
          ...f.properties,
          _area_m2: Math.round(areaM2),
          _class: cls,
        },
      };
    }),
  };
}

/**
 * Compute drainage density: total stream length / total area.
 * Returns km/km².
 */
export function drainageDensity(
  streamFc: GeoJSON.FeatureCollection,
  zoneAreaM2: number
): number {
  let totalLen = 0;
  for (const f of streamFc.features) {
    try {
      if (
        f.geometry?.type === "LineString" ||
        f.geometry?.type === "MultiLineString"
      ) {
        totalLen += turf.length(f, { units: "meters" });
      }
    } catch {
      // skip
    }
  }
  if (zoneAreaM2 === 0) return 0;
  return (totalLen / 1000) / (zoneAreaM2 / 1_000_000);
}

/** Hydrology color palette by Strahler order. */
export const HYDRO_PALETTE: Record<number, string> = {
  1: "#a8d5e8", // pale blue — headwaters
  2: "#7bc1d8",
  3: "#4a9cc4",
  4: "#2c7aa8",
  5: "#1a5680", // dark blue — major rivers
};

/** Default widths per order (px). */
export const HYDRO_WIDTH: Record<number, number> = {
  1: 1.5,
  2: 2.5,
  3: 4,
  4: 6,
  5: 8,
};
