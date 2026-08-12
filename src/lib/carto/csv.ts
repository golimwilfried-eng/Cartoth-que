// ============================================================
// GeoJSON -> CSV (with WKT geometry column)
// ============================================================

function escapeCsv(v: unknown): string {
  if (v === undefined || v === null) return "";
  const s = String(v).replace(/"/g, '""');
  return /[",\n]/.test(s) ? `"${s}"` : s;
}

function geometryToWKT(geom: GeoJSON.Geometry | null | undefined): string {
  if (!geom) return "";
  const pair = (c: number[]) => c.join(" ");
  const ringPair = (r: number[][]) => r.map(pair).join(", ");

  switch (geom.type) {
    case "Point":
      return `POINT (${geom.coordinates.join(" ")})`;
    case "LineString":
      return `LINESTRING (${ringPair(geom.coordinates)})`;
    case "Polygon":
      return `POLYGON (${geom.coordinates
        .map((a) => `(${ringPair(a)})`)
        .join(", ")})`;
    case "MultiPolygon":
      return `MULTIPOLYGON (${geom.coordinates
        .map(
          (p) => `(${p.map((a) => `(${ringPair(a)})`).join(", ")})`
        )
        .join(", ")})`;
    case "MultiLineString":
      return `MULTILINESTRING (${geom.coordinates
        .map((a) => `(${ringPair(a)})`)
        .join(", ")})`;
    case "MultiPoint":
      return `MULTIPOINT (${ringPair(geom.coordinates)})`;
    default:
      return "";
  }
}

export function geojsonToCsv(
  fc: GeoJSON.FeatureCollection
): string {
  const columns = new Set<string>(["geometry_wkt"]);
  for (const f of fc.features) {
    if (!f.properties) continue;
    for (const k of Object.keys(f.properties)) columns.add(k);
  }
  const headers = Array.from(columns);

  const lines = [headers.map(escapeCsv).join(",")];
  for (const f of fc.features) {
    lines.push(
      headers
        .map((col) =>
          col === "geometry_wkt"
            ? escapeCsv(geometryToWKT(f.geometry))
            : escapeCsv(f.properties?.[col])
        )
        .join(",")
    );
  }

  // BOM so Excel reads UTF-8
  return "\uFEFF" + lines.join("\n");
}
