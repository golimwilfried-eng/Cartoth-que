// ============================================================
// Image processing utilities — pixel-level filters for satellite imagery
// ============================================================
// Works by intercepting the tile layer's draw step with a canvas
// wrapper that transforms pixel colors.
// ============================================================

import type { ImageFilter } from "./types";

/**
 * Apply a color filter to a single ImageData object.
 * Used by Leaflet's TileLayer.WrappedCanvas to transform each tile
 * before it's drawn onto the map.
 */
export function applyFilter(
  imgData: ImageData,
  filter: ImageFilter,
  intensity: number
): ImageData {
  if (filter === "none" || intensity === 0) return imgData;

  const data = imgData.data;
  const k = Math.max(0, Math.min(1, intensity));

  switch (filter) {
    case "ndvi":
      // Pseudo-NDVI: (NIR - Red) / (NIR + Red)
      // We don't have NIR, but vegetation is high-Green, low-Red.
      // Approximation: ndvi ≈ (G - R) / (G + R)
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const denom = g + r + 1;
        const ndvi = (g - r) / denom; // range -1..1
        // Map -1..1 to color ramp: brown → yellow → green
        const v = (ndvi + 1) / 2; // 0..1
        const target = ndviColorRamp(v);
        data[i] = lerp(r, target[0], k);
        data[i + 1] = lerp(g, target[1], k);
        data[i + 2] = lerp(b, target[2], k);
      }
      break;

    case "ndwi":
      // Normalized Difference Water Index: (G - NIR) / (G + NIR)
      // Approximation with visible: (B - R) / (B + R) — water = high
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const denom = b + r + 1;
        const ndwi = (b - r) / denom;
        const v = (ndwi + 1) / 2;
        const target = waterColorRamp(v);
        data[i] = lerp(r, target[0], k);
        data[i + 1] = lerp(g, target[1], k);
        data[i + 2] = lerp(b, target[2], k);
      }
      break;

    case "grayscale":
      for (let i = 0; i < data.length; i += 4) {
        const gray =
          0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        data[i] = lerp(data[i], gray, k);
        data[i + 1] = lerp(data[i + 1], gray, k);
        data[i + 2] = lerp(data[i + 2], gray, k);
      }
      break;

    case "contrast": {
      const factor = (1 + k * 2) / 1.0; // 1..3
      const c = 0.5 * (1 - factor);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = clampByte(data[i] * factor + 255 * c);
        data[i + 1] = clampByte(data[i + 1] * factor + 255 * c);
        data[i + 2] = clampByte(data[i + 2] * factor + 255 * c);
      }
      break;
    }

    case "invert":
      for (let i = 0; i < data.length; i += 4) {
        data[i] = lerp(data[i], 255 - data[i], k);
        data[i + 1] = lerp(data[i + 1], 255 - data[i + 1], k);
        data[i + 2] = lerp(data[i + 2], 255 - data[i + 2], k);
      }
      break;

    case "thermal":
      // Map brightness to a thermal color ramp (blue → red → yellow)
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const target = thermalColorRamp(lum);
        data[i] = lerp(r, target[0], k);
        data[i + 1] = lerp(g, target[1], k);
        data[i + 2] = lerp(b, target[2], k);
      }
      break;
  }

  return imgData;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** NDVI-style color ramp: brown (low) → yellow → green (high). */
function ndviColorRamp(v: number): [number, number, number] {
  // v in [0, 1]
  if (v < 0.3) {
    // brown to tan
    const t = v / 0.3;
    return [lerp(120, 200, t), lerp(80, 170, t), lerp(40, 90, t)];
  } else if (v < 0.6) {
    // tan to yellow-green
    const t = (v - 0.3) / 0.3;
    return [lerp(200, 180, t), lerp(170, 200, t), lerp(90, 80, t)];
  } else {
    // yellow-green to dark green
    const t = (v - 0.6) / 0.4;
    return [lerp(180, 50, t), lerp(200, 140, t), lerp(80, 50, t)];
  }
}

/** Water color ramp: white (low NDWI) → light blue → dark blue. */
function waterColorRamp(v: number): [number, number, number] {
  if (v < 0.5) {
    // white to pale blue
    const t = v / 0.5;
    return [lerp(220, 180, t), lerp(220, 210, t), lerp(220, 235, t)];
  } else {
    // pale blue to deep blue
    const t = (v - 0.5) / 0.5;
    return [lerp(180, 20, t), lerp(210, 80, t), lerp(235, 160, t)];
  }
}

/** Thermal color ramp: blue → cyan → green → yellow → red. */
function thermalColorRamp(v: number): [number, number, number] {
  if (v < 0.25) {
    const t = v / 0.25;
    return [0, lerp(0, 200, t), lerp(80, 220, t)];
  } else if (v < 0.5) {
    const t = (v - 0.25) / 0.25;
    return [0, lerp(200, 230, t), lerp(220, 100, t)];
  } else if (v < 0.75) {
    const t = (v - 0.5) / 0.25;
    return [lerp(0, 240, t), lerp(230, 220, t), lerp(100, 60, t)];
  } else {
    const t = (v - 0.75) / 0.25;
    return [lerp(240, 220, t), lerp(220, 50, t), lerp(60, 30, t)];
  }
}

/**
 * Filter a complete canvas image.
 * Convenience wrapper around applyFilter.
 */
export function filterCanvas(
  canvas: HTMLCanvasElement,
  filter: ImageFilter,
  intensity: number
): void {
  if (filter === "none" || intensity === 0) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const filtered = applyFilter(img, filter, intensity);
  ctx.putImageData(filtered, 0, 0);
}

export const FILTER_LABELS: Record<ImageFilter, string> = {
  none: "Aucun filtre",
  ndvi: "NDVI (végétation)",
  ndwi: "NDWI (eau)",
  grayscale: "Niveaux de gris",
  contrast: "Contraste",
  invert: "Inverser couleurs",
  thermal: "Thermique",
};
