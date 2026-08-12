// ============================================================
// GeoJSON utilities — filtering, geometry extraction, helpers
// ============================================================

type LatLng = { lat: number; lng: number };

/** Ray-casting point-in-polygon test. ring = [{lat,lng},...] */
export function pointInPolygon(
  lat: number,
  lon: number,
  ring: { lat: number; lng: number }[]
): boolean {
  let inside = false;
  const pts = ring.map((p) => [p.lat, p.lng]);
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [yi, xi] = pts[i];
    const [yj, xj] = pts[j];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Extract every [lon, lat] coordinate pair from a (Multi)geometry. */
export function extractCoordinates(
  geom: GeoJSON.Geometry | null | undefined
): number[][] {
  if (!geom) return [];
  switch (geom.type) {
    case "Point":
      return [geom.coordinates];
    case "LineString":
    case "MultiPoint":
      return geom.coordinates;
    case "Polygon":
    case "MultiLineString":
      return geom.coordinates.flat();
    case "MultiPolygon":
      return geom.coordinates.flat(2);
    default:
      return [];
  }
}

/** Filter features that have at least one vertex inside the given ring. */
export function filterFeaturesByPolygon(
  geojson: GeoJSON.FeatureCollection,
  ring: { lat: number; lng: number }[]
): GeoJSON.FeatureCollection {
  const features = geojson.features.filter((f) =>
    extractCoordinates(f.geometry).some(([lon, lat]) =>
      pointInPolygon(lat, lon, ring)
    )
  );
  return { type: "FeatureCollection", features };
}

/** Compute approximate geodesic area of a lat/lng ring (m²). */
export function geodesicArea(ring: LatLng[]): number {
  // Use Leaflet's latLngs if available — fallback to Karney's spherical excess
  const R = 6378137; // earth radius (m)
  const n = ring.length;
  if (n < 3) return 0;
  let total = 0;
  const toRad = (d: number) => (d * Math.PI) / 180;
  for (let i = 0; i < n; i++) {
    const p1 = ring[i];
    const p2 = ring[(i + 1) % n];
    total +=
      toRad(p2.lng - p1.lng) *
      (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }
  return Math.abs((total * R * R) / 2);
}

/** Format an area in m² to a human readable string. */
export function formatArea(m2: number): string {
  if (m2 >= 1_000_000) return (m2 / 1_000_000).toFixed(2) + " km²";
  if (m2 >= 10_000) return (m2 / 10_000).toFixed(2) + " ha";
  return m2.toFixed(0) + " m²";
}

/** Compute geodesic distance between two lat/lng points (Haversine, m). */
export function haversineDistance(
  a: LatLng,
  b: LatLng
): number {
  const R = 6378137;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Sum of segment distances for a polyline. */
export function polylineDistance(points: LatLng[]): number {
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    d += haversineDistance(points[i - 1], points[i]);
  }
  return d;
}

/** Format a distance in m to human readable string. */
export function formatDistance(m: number): string {
  if (m >= 1000) return (m / 1000).toFixed(2) + " km";
  return m.toFixed(0) + " m";
}

/** Compute bbox of a GeoJSON FeatureCollection. */
export function geojsonBBox(
  fc: GeoJSON.FeatureCollection
): [number, number, number, number] | null {
  let minLat = Infinity,
    minLng = Infinity,
    maxLat = -Infinity,
    maxLng = -Infinity;
  for (const f of fc.features) {
    for (const [lon, lat] of extractCoordinates(f.geometry)) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lon < minLng) minLng = lon;
      if (lon > maxLng) maxLng = lon;
    }
  }
  if (!isFinite(minLat)) return null;
  return [minLat, minLng, maxLat, maxLng];
}

/** Count features in a GeoJSON object (defensive against malformed data). */
export function countFeatures(
  fc: GeoJSON.FeatureCollection | null | undefined
): number {
  return fc?.features?.length ?? 0;
}

/** Safe bbox area in deg². */
export function bboxArea(
  bbox: [number, number, number, number]
): number {
  const [s, w, n, e] = bbox;
  return Math.abs(n - s) * Math.abs(e - w);
}

/** Max bbox area in deg² to query Overpass (avoid timeouts) */
export const MAX_BBOX_AREA_DEG2: number = 0.75;

// end of file
