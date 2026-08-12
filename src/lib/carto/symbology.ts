// ============================================================
// Advanced symbology — categorized, graduated, heatmap
// ============================================================

export type SymbologyType = "single" | "categorized" | "graduated" | "heatmap";

export interface SymbologyConfig {
  type: SymbologyType;
  field?: string;
  colorRamp?: string[];
  classes?: number;
}

export const COLOR_RAMPS: Record<string, string[]> = {
  viridis: ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"],
  ylorrd: ["#ffffb2", "#fecc5c", "#fd8d3c", "#f03b20", "#bd0026"],
  blues: ["#f7fbff", "#c6dbef", "#6baed6", "#2171b5", "#08306b"],
  greens: ["#f7fcf5", "#bae4b3", "#74c476", "#31a354", "#006d2c"],
  reds: ["#fff5f0", "#fcbba1", "#fc9272", "#ef3b2c", "#a50f15"],
  spectral: ["#5e4fa2", "#3288bd", "#66c2a5", "#abdda4", "#e6f598", "#fee08b", "#fdae61", "#f46d43", "#d53e4f", "#9e0142"],
  set1: ["#e41a1c", "#377eb8", "#4daf4a", "#984ea3", "#ff7f00", "#ffff33", "#a65628", "#f781bf"],
  dark2: ["#1b9e77", "#d95f02", "#7570b3", "#e7298a", "#66a61e", "#e6ab02", "#a6761d", "#666666"],
};

export function getUniqueValues(fc: GeoJSON.FeatureCollection, field: string): (string | number)[] {
  const values = new Set<string | number>();
  for (const f of fc.features) {
    if (f.properties && f.properties[field] !== undefined && f.properties[field] !== null) {
      values.add(f.properties[field] as string | number);
    }
  }
  return Array.from(values);
}

export function getNumericRange(fc: GeoJSON.FeatureCollection, field: string): { min: number; max: number } | null {
  let min = Infinity, max = -Infinity, count = 0;
  for (const f of fc.features) {
    if (f.properties) {
      const v = Number(f.properties[field]);
      if (isFinite(v)) { if (v < min) min = v; if (v > max) max = v; count++; }
    }
  }
  if (count === 0) return null;
  return { min, max };
}

export function classifyEqual(min: number, max: number, classes: number): number[] {
  const step = (max - min) / classes;
  const breaks: number[] = [];
  for (let i = 0; i <= classes; i++) breaks.push(min + i * step);
  return breaks;
}

export function getColorForValue(value: number, breaks: number[], ramp: string[]): string {
  for (let i = 0; i < breaks.length - 1; i++) {
    if (value >= breaks[i] && value <= breaks[i + 1]) return ramp[Math.min(i, ramp.length - 1)];
  }
  return ramp[ramp.length - 1];
}

export function buildSymbologyStyle(layer: any, config: SymbologyConfig): (feature: GeoJSON.Feature) => any {
  const baseColor = layer.color;
  if (config.type === "single" || !config.field) {
    return () => ({ color: baseColor, weight: 2, fillOpacity: 0.18 });
  }
  if (config.type === "categorized") {
    const values = getUniqueValues(layer.geojson, config.field);
    const ramp = config.colorRamp || COLOR_RAMPS.set1;
    const colorMap = new Map<string, string>();
    values.forEach((v, i) => colorMap.set(String(v), ramp[i % ramp.length]));
    return (feature) => {
      const val = feature.properties?.[config.field!];
      return { color: colorMap.get(String(val)) || baseColor, weight: 2, fillOpacity: 0.3 };
    };
  }
  if (config.type === "graduated") {
    const range = getNumericRange(layer.geojson, config.field);
    if (!range) return () => ({ color: baseColor, weight: 2, fillOpacity: 0.18 });
    const classes = config.classes || 5;
    const ramp = config.colorRamp || COLOR_RAMPS.ylorrd;
    const breaks = classifyEqual(range.min, range.max, classes);
    return (feature) => {
      const val = Number(feature.properties?.[config.field!]);
      return { color: isFinite(val) ? getColorForValue(val, breaks, ramp) : baseColor, weight: 2, fillOpacity: 0.3 };
    };
  }
  if (config.type === "heatmap") {
    const range = getNumericRange(layer.geojson, config.field);
    if (!range) return () => ({ color: baseColor, weight: 0, fillOpacity: 0.5 });
    const ramp = config.colorRamp || COLOR_RAMPS.spectral;
    return (feature) => {
      const val = Number(feature.properties?.[config.field!]);
      const t = isFinite(val) ? (val - range.min) / (range.max - range.min || 1) : 0.5;
      return { color: ramp[Math.min(Math.floor(t * ramp.length), ramp.length - 1)], weight: 0, fillOpacity: 0.6 };
    };
  }
  return () => ({ color: baseColor, weight: 2, fillOpacity: 0.18 });
}

export function buildSymbologyLegend(layer: any, config: SymbologyConfig): { label: string; color: string }[] {
  if (config.type === "single" || !config.field) return [{ label: layer.name, color: layer.color }];
  if (config.type === "categorized") {
    const values = getUniqueValues(layer.geojson, config.field);
    const ramp = config.colorRamp || COLOR_RAMPS.set1;
    return values.slice(0, 20).map((v, i) => ({ label: String(v), color: ramp[i % ramp.length] }));
  }
  if (config.type === "graduated" || config.type === "heatmap") {
    const range = getNumericRange(layer.geojson, config.field);
    if (!range) return [{ label: layer.name, color: layer.color }];
    const classes = config.classes || 5;
    const ramp = config.colorRamp || (config.type === "heatmap" ? COLOR_RAMPS.spectral : COLOR_RAMPS.ylorrd);
    const breaks = classifyEqual(range.min, range.max, classes);
    const legend: { label: string; color: string }[] = [];
    for (let i = 0; i < breaks.length - 1; i++) {
      legend.push({ label: `${breaks[i].toFixed(1)} - ${breaks[i + 1].toFixed(1)}`, color: ramp[Math.min(i, ramp.length - 1)] });
    }
    return legend;
  }
  return [{ label: layer.name, color: layer.color }];
}
