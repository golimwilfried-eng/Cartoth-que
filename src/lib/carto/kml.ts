// ============================================================
// KML <-> GeoJSON conversion (no external deps)
// ============================================================

function parseKmlCoords(text: string): number[][] {
  return text
    .trim()
    .split(/\s+/)
    .map((t) => {
      const parts = t.split(",").map(Number);
      const [lon, lat, alt] = parts;
      if (parts.length >= 3) return [lon, lat, alt];
      return [lon, lat];
    });
}

export function kmlToGeoJSON(
  kmlText: string
): GeoJSON.FeatureCollection {
  const dom = new DOMParser().parseFromString(kmlText, "text/xml");
  const placemarks = Array.from(dom.getElementsByTagName("Placemark"));
  const features: GeoJSON.Feature[] = [];

  for (const pm of placemarks) {
    const nameEl = pm.getElementsByTagName("name")[0];
    const name = nameEl?.textContent ?? "";

    const parseCoords = (text: string | undefined): number[][] =>
      text ? parseKmlCoords(text) : [];

    let geometry: GeoJSON.Geometry | null = null;
    const pt = pm.getElementsByTagName("Point")[0];
    const ls = pm.getElementsByTagName("LineString")[0];
    const poly = pm.getElementsByTagName("Polygon")[0];

    if (pt) {
      const c = pt.getElementsByTagName("coordinates")[0];
      if (c) {
        const coords = parseCoords(c.textContent ?? "");
        if (coords[0]) geometry = { type: "Point", coordinates: coords[0] };
      }
    } else if (ls) {
      const c = ls.getElementsByTagName("coordinates")[0];
      if (c) {
        const coords = parseCoords(c.textContent ?? "");
        if (coords.length)
          geometry = { type: "LineString", coordinates: coords };
      }
    } else if (poly) {
      const ext = poly.getElementsByTagName("outerBoundaryIs")[0];
      const c = ext?.getElementsByTagName("coordinates")[0];
      if (c) {
        const coords = parseCoords(c.textContent ?? "");
        if (coords.length)
          geometry = { type: "Polygon", coordinates: [coords] };
      }
    }

    if (geometry) {
      features.push({
        type: "Feature",
        properties: { name },
        geometry,
      });
    }
  }

  return { type: "FeatureCollection", features };
}

function escapeXml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function geometryToKml(geom: GeoJSON.Geometry): string {
  const fmtPair = (c: number[]) => c.join(",");
  switch (geom.type) {
    case "Point":
      return (
        "<Point><coordinates>" +
        fmtPair(geom.coordinates) +
        "</coordinates></Point>"
      );
    case "LineString":
      return (
        "<LineString><coordinates>" +
        geom.coordinates.map(fmtPair).join(" ") +
        "</coordinates></LineString>"
      );
    case "Polygon": {
      const [ext, ...holes] = geom.coordinates;
      let kml =
        "<Polygon><outerBoundaryIs><LinearRing><coordinates>" +
        ext.map(fmtPair).join(" ") +
        "</coordinates></LinearRing></outerBoundaryIs>";
      for (const h of holes) {
        kml +=
          '<innerBoundaryIs><LinearRing><coordinates>' +
          h.map(fmtPair).join(" ") +
          "</coordinates></LinearRing></innerBoundaryIs>";
      }
      return kml + "</Polygon>";
    }
    case "MultiPolygon":
      return (
        "<MultiGeometry>" +
        geom.coordinates
          .map((p) =>
            geometryToKml({ type: "Polygon", coordinates: p })
          )
          .join("") +
        "</MultiGeometry>"
      );
    case "MultiLineString":
      return (
        "<MultiGeometry>" +
        geom.coordinates
          .map((l) =>
            geometryToKml({ type: "LineString", coordinates: l })
          )
          .join("") +
        "</MultiGeometry>"
      );
    case "MultiPoint":
      return (
        "<MultiGeometry>" +
        geom.coordinates
          .map((p) =>
            geometryToKml({ type: "Point", coordinates: p })
          )
          .join("") +
        "</MultiGeometry>"
      );
    default:
      return "";
  }
}

export function geojsonToKml(
  fc: GeoJSON.FeatureCollection
): string {
  const placemarks = fc.features
    .map((f) => {
      const name =
        f.properties?.name || f.properties?.nom || "";
      const desc = f.properties
        ? Object.entries(f.properties)
            .map(([k, v]) => `${k}: ${v}`)
            .join("&#10;")
        : "";
      return (
        "<Placemark><name>" +
        escapeXml(name) +
        "</name><description>" +
        escapeXml(desc) +
        "</description>" +
        (f.geometry ? geometryToKml(f.geometry) : "") +
        "</Placemark>"
      );
    })
    .join("\n");

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>\n' +
    placemarks +
    "\n</Document></kml>"
  );
}
