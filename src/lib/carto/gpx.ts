// ============================================================
// GeoJSON -> GPX conversion
// ============================================================

function escapeXml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function geojsonToGpx(
  fc: GeoJSON.FeatureCollection
): string {
  let wpts = "";
  let trks = "";

  for (const f of fc.features) {
    const geom = f.geometry;
    if (!geom) continue;
    const name = escapeXml(f.properties?.name || f.properties?.nom || "");

    const trace = (coords: number[][]) =>
      coords
        .map(
          (c) =>
            `<trkpt lat="${c[1]}" lon="${c[0]}"></trkpt>`
        )
        .join("");

    switch (geom.type) {
      case "Point":
        wpts += `<wpt lat="${geom.coordinates[1]}" lon="${geom.coordinates[0]}"><name>${name}</name></wpt>\n`;
        break;
      case "LineString":
        trks += `<trk><name>${name}</name><trkseg>${trace(
          geom.coordinates
        )}</trkseg></trk>\n`;
        break;
      case "MultiLineString":
        for (const l of geom.coordinates) {
          trks += `<trk><name>${name}</name><trkseg>${trace(
            l
          )}</trkseg></trk>\n`;
        }
        break;
      case "Polygon":
        for (const a of geom.coordinates) {
          trks += `<trk><name>${name}</name><trkseg>${trace(
            a
          )}</trkseg></trk>\n`;
        }
        break;
      case "MultiPolygon":
        for (const p of geom.coordinates) {
          for (const a of p) {
            trks += `<trk><name>${name}</name><trkseg>${trace(
              a
            )}</trkseg></trk>\n`;
          }
        }
        break;
    }
  }

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<gpx version="1.1" creator="Cartotheque Kankyo" xmlns="http://www.topografix.com/GPX/1/1">\n' +
    wpts +
    trks +
    "</gpx>"
  );
}
