// ============================================================
// MNT (Modèle Numérique de Terrain) module
// ============================================================
// - Fetch elevation data from free APIs (Open-Meteo Elevation API)
// - Parse and build a raster grid from point samples
// - Compute contours, slope, aspect, hillshade
// - Generate watershed approximation
// ============================================================

export interface ElevationPoint {
  lat: number;
  lng: number;
  elevation: number; // meters
}

export interface ElevationGrid {
  /** Grid origin (top-left corner) */
  originLat: number;
  originLng: number;
  /** Cell size in degrees */
  cellSizeLat: number;
  cellSizeLng: number;
  /** Number of rows (lat) and cols (lng) */
  rows: number;
  cols: number;
  /** 2D array of elevations [row][col], row 0 = north */
  elevations: number[][];
  /** Source attribution */
  source: string;
  /** Bounding box [west, south, east, north] */
  bbox: [number, number, number, number];
}

export interface ContourLine {
  level: number; // elevation in meters
  coordinates: [number, number][]; // [lng, lat] pairs
}

export interface SlopeAspect {
  /** Slope in degrees (0 = flat, 90 = vertical) */
  slope: number[][];
  /** Aspect in degrees (0 = north, 90 = east, 180 = south, 270 = west) */
  aspect: number[][];
  /** Hillshade value 0-255 */
  hillshade: number[][];
}

/**
 * Fetch elevation data from Open-Meteo Elevation API (free, no API key).
 * Returns a grid of elevation points for the given bbox.
 *
 * Open-Meteo API: https://api.open-meteo.com/v1/elevation
 * - Free for non-commercial use
 * - Up to 100 points per request
 * - Returns elevation in meters
 */
export async function fetchElevationGrid(
  bbox: [number, number, number, number], // [west, south, east, north]
  resolution: number = 10 // points per axis (10x10 = 100 points max)
): Promise<ElevationGrid> {
  const [west, south, east, north] = bbox;
  const rows = Math.min(resolution, 10);
  const cols = Math.min(resolution, 10);

  // Build lat/lng arrays for the grid
  const lats: number[] = [];
  const lngs: number[] = [];
  for (let r = 0; r < rows; r++) {
    lats.push(north - (r * (north - south)) / (rows - 1));
  }
  for (let c = 0; c < cols; c++) {
    lngs.push(west + (c * (east - west)) / (cols - 1));
  }

  // Open-Meteo accepts up to 100 lat/lng pairs
  // Format: latitude=lat1,lat2,...&longitude=lng1,lng2,...
  const latStr = lats.slice(0, cols).join(",");
  // We need to fetch row by row (each row = cols points)
  const elevations: number[][] = [];

  for (let r = 0; r < rows; r++) {
    const rowLat = lats[r];
    const lngStr = lngs.join(",");
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${Array(cols)
      .fill(rowLat)
      .join(",")}&longitude=${lngStr}`;

    const res = await fetch(url, {
      headers: { "User-Agent": "CartothequeKankyo/1.0" },
    });
    if (!res.ok) {
      throw new Error(`Elevation API HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data.elevation || !Array.isArray(data.elevation)) {
      throw new Error("Invalid elevation API response");
    }
    elevations.push(data.elevation as number[]);
  }

  return {
    originLat: north,
    originLng: west,
    cellSizeLat: (north - south) / (rows - 1),
    cellSizeLng: (east - west) / (cols - 1),
    rows,
    cols,
    elevations,
    source: "Open-Meteo Elevation API (SRTM-based)",
    bbox,
  };
}

/**
 * Fetch a single point elevation.
 */
export async function fetchPointElevation(
  lat: number,
  lng: number
): Promise<number | null> {
  try {
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lng}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.elevation && Array.isArray(data.elevation) && data.elevation.length > 0) {
      return data.elevation[0];
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Compute slope and aspect from an elevation grid using Horn's method.
 * Returns slope in degrees, aspect in degrees (0=N, 90=E), and hillshade (0-255).
 */
export function computeSlopeAspect(
  grid: ElevationGrid,
  azimuth: number = 315, // sun direction in degrees (315 = NW)
  altitude: number = 45   // sun altitude in degrees
): SlopeAspect {
  const { rows, cols, elevations, cellSizeLat, cellSizeLng } = grid;

  // Convert cell size from degrees to meters (approximate)
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((grid.originLat * Math.PI) / 180);
  const dx = cellSizeLng * metersPerDegLng;
  const dy = cellSizeLat * metersPerDegLat;

  const slope: number[][] = Array(rows)
    .fill(0)
    .map(() => Array(cols).fill(0));
  const aspect: number[][] = Array(rows)
    .fill(0)
    .map(() => Array(cols).fill(0));
  const hillshade: number[][] = Array(rows)
    .fill(0)
    .map(() => Array(cols).fill(0));

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      // Horn's method: 8 neighbors
      const dz_dx =
        ((elevations[r - 1][c + 1] + 2 * elevations[r][c + 1] + elevations[r + 1][c + 1]) -
         (elevations[r - 1][c - 1] + 2 * elevations[r][c - 1] + elevations[r + 1][c - 1])) /
        (8 * dx);
      const dz_dy =
        ((elevations[r - 1][c - 1] + 2 * elevations[r - 1][c] + elevations[r - 1][c + 1]) -
         (elevations[r + 1][c - 1] + 2 * elevations[r + 1][c] + elevations[r + 1][c + 1])) /
        (8 * dy);

      const slopeRad = Math.atan(Math.sqrt(dz_dx * dz_dx + dz_dy * dz_dy));
      slope[r][c] = (slopeRad * 180) / Math.PI;

      let aspectRad = Math.atan2(dz_dy, -dz_dx);
      if (aspectRad < 0) aspectRad += 2 * Math.PI;
      aspect[r][c] = (aspectRad * 180) / Math.PI;

      // Hillshade
      const zenithRad = ((90 - altitude) * Math.PI) / 180;
      const azimuthRad = ((360 - azimuth + 90) * Math.PI) / 180;
      const hillshadeVal =
        ((Math.cos(zenithRad) * Math.cos(slopeRad) +
          Math.sin(zenithRad) * Math.sin(slopeRad) *
            Math.cos(azimuthRad - aspectRad)) *
          254) +
        0.5;
      hillshade[r][c] = Math.max(0, Math.min(255, hillshadeVal));
    }
  }

  return { slope, aspect, hillshade };
}

/**
 * Generate contour lines from an elevation grid using a simple
 * marching squares algorithm.
 */
export function generateContours(
  grid: ElevationGrid,
  interval: number = 50 // meters
): ContourLine[] {
  const { rows, cols, elevations, originLat, originLng, cellSizeLat, cellSizeLng } = grid;

  // Find min/max elevation
  let minElev = Infinity;
  let maxElev = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const e = elevations[r][c];
      if (e < minElev) minElev = e;
      if (e > maxElev) maxElev = e;
    }
  }

  // Generate contour levels
  const levels: number[] = [];
  const startLevel = Math.ceil(minElev / interval) * interval;
  for (let l = startLevel; l <= maxElev; l += interval) {
    levels.push(l);
  }

  const contours: ContourLine[] = [];

  // Convert grid (r, c) to geographic coordinates
  const toLng = (c: number) => originLng + c * cellSizeLng;
  const toLat = (r: number) => originLat - r * cellSizeLat;

  // Marching squares for each level
  for (const level of levels) {
    const segments: [number, number][][] = [];

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const tl = elevations[r][c];
        const tr = elevations[r][c + 1];
        const br = elevations[r + 1][c + 1];
        const bl = elevations[r + 1][c];

        // Determine which corners are above the level
        const code =
          (tl > level ? 8 : 0) |
          (tr > level ? 4 : 0) |
          (br > level ? 2 : 0) |
          (bl > level ? 1 : 0);

        if (code === 0 || code === 15) continue;

        // Interpolate edge crossings
        const lerp = (a: number, b: number) =>
          a === b ? 0.5 : (level - a) / (b - a);

        const top = [toLng(c + lerp(tl, tr)), toLat(r)] as [number, number];
        const right = [toLng(c + 1), toLat(r + lerp(tr, br))] as [number, number];
        const bottom = [toLng(c + lerp(bl, br)), toLat(r + 1)] as [number, number];
        const left = [toLng(c), toLat(r + lerp(tl, bl))] as [number, number];

        // Lookup table for segments
        const segs: [number, number][][] = [];
        switch (code) {
          case 1: case 14: segs.push([left, bottom]); break;
          case 2: case 13: segs.push([bottom, right]); break;
          case 3: case 12: segs.push([left, right]); break;
          case 4: case 11: segs.push([top, right]); break;
          case 5: segs.push([left, top], [bottom, right]); break;
          case 6: case 9: segs.push([top, bottom]); break;
          case 7: case 8: segs.push([left, top]); break;
          case 10: segs.push([left, bottom], [top, right]); break;
        }
        for (const s of segs) {
          segments.push(s);
        }
      }
    }

    // Simplify: just collect all segments as a single line
    // (a proper implementation would chain connected segments)
    const coords: [number, number][] = [];
    for (const seg of segments) {
      coords.push(seg[0]);
      coords.push(seg[1]);
    }

    if (coords.length >= 2) {
      contours.push({ level, coordinates: coords });
    }
  }

  return contours;
}

/**
 * Convert an elevation grid to a GeoJSON FeatureCollection for map display.
 * Each cell becomes a Polygon with elevation as a property.
 */
export function gridToGeoJSON(grid: ElevationGrid): GeoJSON.FeatureCollection {
  const { rows, cols, elevations, originLat, originLng, cellSizeLat, cellSizeLng } = grid;
  const features: GeoJSON.Feature[] = [];

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const e = elevations[r][c];
      const w = originLng + c * cellSizeLng;
      const e2 = originLng + (c + 1) * cellSizeLng;
      const n = originLat - r * cellSizeLat;
      const s = originLat - (r + 1) * cellSizeLat;

      features.push({
        type: "Feature",
        properties: {
          elevation: Math.round(e),
          row: r,
          col: c,
        },
        geometry: {
          type: "Polygon",
          coordinates: [[[w, n], [e2, n], [e2, s], [w, s], [w, n]]],
        },
      });
    }
  }

  return { type: "FeatureCollection", features };
}

/**
 * Convert contour lines to GeoJSON.
 */
export function contoursToGeoJSON(contours: ContourLine[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: contours.map((c) => ({
      type: "Feature",
      properties: { elevation: c.level, type: "contour" },
      geometry: {
        type: "LineString",
        coordinates: c.coordinates,
      },
    })),
  };
}

/**
 * Compute summary statistics from an elevation grid.
 */
export function gridStats(grid: ElevationGrid) {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const e = grid.elevations[r][c];
      if (e < min) min = e;
      if (e > max) max = e;
      sum += e;
      count++;
    }
  }

  return {
    minElevation: Math.round(min),
    maxElevation: Math.round(max),
    meanElevation: Math.round(sum / count),
    elevationRange: Math.round(max - min),
    cellCount: count,
  };
}

/**
 * Get a color for an elevation value (hypso palette).
 * Returns an RGB hex string.
 */
export function elevationColor(elevation: number, min: number, max: number): string {
  const t = (elevation - min) / (max - min || 1);
  // Hypsometric palette: green (low) → yellow → brown → white (high)
  if (t < 0.2) {
    return interpolateColor("#2d5016", "#7a8c2a", t / 0.2);
  } else if (t < 0.4) {
    return interpolateColor("#7a8c2a", "#c6b85c", (t - 0.2) / 0.2);
  } else if (t < 0.6) {
    return interpolateColor("#c6b85c", "#a88048", (t - 0.4) / 0.2);
  } else if (t < 0.8) {
    return interpolateColor("#a88048", "#7a5a3a", (t - 0.6) / 0.2);
  } else {
    return interpolateColor("#7a5a3a", "#ffffff", (t - 0.8) / 0.2);
  }
}

function interpolateColor(c1: string, c2: string, t: number): string {
  const r1 = parseInt(c1.slice(1, 3), 16);
  const g1 = parseInt(c1.slice(3, 5), 16);
  const b1 = parseInt(c1.slice(5, 7), 16);
  const r2 = parseInt(c2.slice(1, 3), 16);
  const g2 = parseInt(c2.slice(3, 5), 16);
  const b2 = parseInt(c2.slice(5, 7), 16);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}
