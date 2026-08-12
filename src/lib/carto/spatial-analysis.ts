// ============================================================
// Spatial analysis helpers — built on turf.js
// ============================================================

import * as turf from "@turf/turf";
import type { ZoneInfo } from "./types";

/**
 * Build a circular buffer zone around a feature collection.
 * Returns a new FeatureCollection of buffer polygons.
 */
export function bufferFeatures(
  fc: GeoJSON.FeatureCollection,
  radiusMeters: number
): GeoJSON.FeatureCollection {
  const buffers: GeoJSON.Feature[] = [];
  for (const f of fc.features) {
    try {
      const buf = turf.buffer(f, radiusMeters, {
        units: "meters",
        steps: 16,
      });
      if (buf) buffers.push(buf);
    } catch {
      // skip features that can't be buffered (e.g., degenerate geometry)
    }
  }
  return {
    type: "FeatureCollection",
    features: buffers,
  };
}

/**
 * Compute the union (merge) of all polygon features into a single
 * dissolved polygon. Useful for "merge all water bodies" operations.
 */
export function dissolvePolygons(
  fc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  const polygons = fc.features.filter((f) =>
    ["Polygon", "MultiPolygon"].includes(f.geometry?.type ?? "")
  );
  if (polygons.length === 0) return { type: "FeatureCollection", features: [] };
  try {
    const dissolved = turf.union(
      turf.featureCollection(polygons) as any
    );
    return {
      type: "FeatureCollection",
      features: dissolved ? [dissolved] : polygons,
    };
  } catch {
    return { type: "FeatureCollection", features: polygons };
  }
}

/**
 * Compute intersection between two feature collections.
 * Returns features from `fcA` clipped to the geometry of `clipFc`.
 */
export function intersectFeatures(
  fcA: GeoJSON.FeatureCollection,
  clipFc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  const result: GeoJSON.Feature[] = [];
  // Build a single clip geometry (union of all clip features)
  const clipPolys = clipFc.features.filter((f) =>
    ["Polygon", "MultiPolygon"].includes(f.geometry?.type ?? "")
  );
  if (clipPolys.length === 0) return { type: "FeatureCollection", features: [] };

  let clipGeom: GeoJSON.Feature | null = clipPolys[0];
  for (let i = 1; i < clipPolys.length; i++) {
    try {
      clipGeom = turf.intersect(
        turf.featureCollection([clipGeom as any, clipPolys[i] as any]) as any
      ) as any;
      if (!clipGeom) break;
    } catch {
      // skip on error
    }
  }
  if (!clipGeom) return { type: "FeatureCollection", features: [] };

  for (const f of fcA.features) {
    try {
      const inter = turf.intersect(
        turf.featureCollection([f as any, clipGeom as any]) as any
      );
      if (inter) {
        result.push({
          ...inter,
          properties: { ...f.properties, _intersect: true },
        });
      }
    } catch {
      // skip
    }
  }
  return { type: "FeatureCollection", features: result };
}

/**
 * Compute the difference (erase) of fcA by clipFc.
 * Returns features from fcA with the clip geometry subtracted.
 */
export function differenceFeatures(
  fcA: GeoJSON.FeatureCollection,
  clipFc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  const result: GeoJSON.Feature[] = [];
  const clipPolys = clipFc.features.filter((f) =>
    ["Polygon", "MultiPolygon"].includes(f.geometry?.type ?? "")
  );
  if (clipPolys.length === 0) return fcA;

  let clipGeom: GeoJSON.Feature | null = clipPolys[0];
  for (let i = 1; i < clipPolys.length; i++) {
    try {
      clipGeom = turf.union(
        turf.featureCollection([clipGeom as any, clipPolys[i] as any]) as any
      ) as any;
    } catch {
      // skip
    }
  }
  if (!clipGeom) return fcA;

  for (const f of fcA.features) {
    try {
      const diff = turf.difference(
        turf.featureCollection([f as any, clipGeom as any]) as any
      );
      if (diff) result.push({ ...diff, properties: f.properties });
    } catch {
      result.push(f);
    }
  }
  return { type: "FeatureCollection", features: result };
}

/**
 * Compute statistics about features inside a zone.
 */
export interface ZoneStats {
  totalFeatures: number;
  totalAreaM2: number;
  totalLengthM: number;
  byType: Record<string, { count: number; areaM2?: number; lengthM?: number }>;
}

export function computeZoneStats(
  fc: GeoJSON.FeatureCollection
): ZoneStats {
  const stats: ZoneStats = {
    totalFeatures: fc.features.length,
    totalAreaM2: 0,
    totalLengthM: 0,
    byType: {},
  };

  for (const f of fc.features) {
    const geom = f.geometry;
    if (!geom) continue;
    const type = geom.type;
    if (!stats.byType[type]) {
      stats.byType[type] = { count: 0 };
    }
    stats.byType[type].count++;

    try {
      if (geom.type === "Polygon" || geom.type === "MultiPolygon") {
        const area = turf.area(f);
        stats.totalAreaM2 += area;
        stats.byType[type].areaM2 =
          (stats.byType[type].areaM2 ?? 0) + area;
      } else if (geom.type === "LineString" || geom.type === "MultiLineString") {
        const length = turf.length(f, { units: "meters" });
        stats.totalLengthM += length;
        stats.byType[type].lengthM =
          (stats.byType[type].lengthM ?? 0) + length;
      }
    } catch {
      // skip measurement errors
    }
  }

  return stats;
}

/**
 * Find all points within a given distance of each other (clustering).
 * Returns groups of feature indices.
 */
export function clusterPoints(
  fc: GeoJSON.FeatureCollection,
  distanceM: number
): number[][] {
  const points: { idx: number; coord: [number, number] }[] = [];
  fc.features.forEach((f, idx) => {
    if (f.geometry?.type === "Point") {
      points.push({
        idx,
        coord: f.geometry.coordinates as [number, number],
      });
    }
  });

  const visited = new Set<number>();
  const clusters: number[][] = [];

  for (let i = 0; i < points.length; i++) {
    if (visited.has(i)) continue;
    const cluster: number[] = [points[i].idx];
    visited.add(i);
    for (let j = i + 1; j < points.length; j++) {
      if (visited.has(j)) continue;
      const d = turf.distance(points[i].coord, points[j].coord, {
        units: "meters",
      });
      if (d <= distanceM) {
        cluster.push(points[j].idx);
        visited.add(j);
      }
    }
    clusters.push(cluster);
  }
  return clusters;
}

/**
 * Generate a Voronoi tessellation from point features.
 */
export function voronoiFromPoints(
  fc: GeoJSON.FeatureCollection,
  bbox?: [number, number, number, number]
): GeoJSON.FeatureCollection {
  const points = fc.features.filter(
    (f): f is GeoJSON.Feature<GeoJSON.Point> => f.geometry?.type === "Point"
  );
  if (points.length < 3) {
    return { type: "FeatureCollection", features: [] };
  }
  try {
    const pts = turf.featureCollection(
      points.map((p) =>
        turf.point(p.geometry.coordinates as [number, number])
      )
    );
    const voronoi = turf.voronoi(pts, { bbox: bbox ?? undefined });
    return voronoi as GeoJSON.FeatureCollection;
  } catch {
    return { type: "FeatureCollection", features: [] };
  }
}

/**
 * Generate a convex hull from point features.
 */
export function convexHull(
  fc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  const points = fc.features.filter(
    (f): f is GeoJSON.Feature<GeoJSON.Point> => f.geometry?.type === "Point"
  );
  if (points.length < 3) {
    return { type: "FeatureCollection", features: [] };
  }
  try {
    const pts = turf.featureCollection(
      points.map((p) =>
        turf.point(p.geometry.coordinates as [number, number])
      )
    );
    const hull = turf.convex(pts);
    return hull
      ? { type: "FeatureCollection", features: [hull] }
      : { type: "FeatureCollection", features: [] };
  } catch {
    return { type: "FeatureCollection", features: [] };
  }
}

/**
 * Compute the centroid of all features in a collection.
 */
export function computeCentroid(
  fc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  try {
    const c = turf.centroid(fc);
    return { type: "FeatureCollection", features: [c] };
  } catch {
    return { type: "FeatureCollection", features: [] };
  }
}

/**
 * Compute the bounding box (as a polygon feature) of a FeatureCollection.
 */
export function boundingBox(
  fc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  try {
    const bbox = turf.bbox(fc);
    const poly = turf.bboxPolygon(bbox);
    return { type: "FeatureCollection", features: [poly] };
  } catch {
    return { type: "FeatureCollection", features: [] };
  }
}

/**
 * Tessellate (triangulate) a polygon feature collection using Delaunay.
 */
export function tessellate(
  fc: GeoJSON.FeatureCollection
): GeoJSON.FeatureCollection {
  const points: [number, number][] = [];
  for (const f of fc.features) {
    if (!f.geometry) continue;
    const g = f.geometry;
    if (g.type === "Point") {
      points.push(g.coordinates as [number, number]);
    } else if (g.type === "LineString") {
      for (const c of g.coordinates) points.push(c as [number, number]);
    } else if (g.type === "Polygon") {
      for (const c of g.coordinates[0]) points.push(c as [number, number]);
    }
  }
  if (points.length < 3) {
    return { type: "FeatureCollection", features: [] };
  }
  try {
    const tin = turf.tin(
      turf.featureCollection(points.map((p) => turf.point(p)))
    );
    return tin as GeoJSON.FeatureCollection;
  } catch {
    return { type: "FeatureCollection", features: [] };
  }
}

/**
 * Compute total area of all polygon features (m²).
 */
export function totalArea(fc: GeoJSON.FeatureCollection): number {
  let total = 0;
  for (const f of fc.features) {
    try {
      if (
        f.geometry?.type === "Polygon" ||
        f.geometry?.type === "MultiPolygon"
      ) {
        total += turf.area(f);
      }
    } catch {
      // skip
    }
  }
  return total;
}

/**
 * Compute total length of all line features (m).
 */
export function totalLength(fc: GeoJSON.FeatureCollection): number {
  let total = 0;
  for (const f of fc.features) {
    try {
      if (
        f.geometry?.type === "LineString" ||
        f.geometry?.type === "MultiLineString"
      ) {
        total += turf.length(f, { units: "meters" });
      }
    } catch {
      // skip
    }
  }
  return total;
}

/** Format area as ha or km². */
export function formatAreaSmart(m2: number): string {
  if (m2 >= 1_000_000) return (m2 / 1_000_000).toFixed(2) + " km²";
  if (m2 >= 10_000) return (m2 / 10_000).toFixed(2) + " ha";
  return m2.toFixed(0) + " m²";
}

/** Format length as m or km. */
export function formatLengthSmart(m: number): string {
  if (m >= 1000) return (m / 1000).toFixed(2) + " km";
  return m.toFixed(0) + " m";
}

/**
 * Compute the zone's bounding box as a polygon ring (lat,lng pairs).
 */
export function zoneAsPolygon(zone: ZoneInfo): GeoJSON.Feature | null {
  if (!zone.bbox) return null;
  const [s, w, n, e] = zone.bbox;
  return {
    type: "Feature",
    properties: { name: "Zone d'étude" },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [w, s],
          [e, s],
          [e, n],
          [w, n],
          [w, s],
        ],
      ],
    },
  };
}
