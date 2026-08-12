"use client";

import { type RefObject, useState, useMemo } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import { type SymbologyType, type SymbologyConfig, COLOR_RAMPS, getUniqueValues, getNumericRange, classifyEqual, buildSymbologyStyle, buildSymbologyLegend } from "@/lib/carto/symbology";
import { Palette, Eye, RefreshCw, BarChart3 } from "lucide-react";

interface Props { managerRef: RefObject<any>; }

/**
 * Compute a simple histogram (counts per bin) for a numeric field on the layer.
 * Uses the same range as the symbology so the bars line up with the class breaks.
 */
function computeHistogram(
  fc: GeoJSON.FeatureCollection,
  field: string,
  min: number,
  max: number,
  binCount: number
): { counts: number[]; binEdges: number[] } {
  const range = Math.max(max - min, 1e-9);
  const step = range / binCount;
  const edges: number[] = [];
  for (let i = 0; i <= binCount; i++) edges.push(min + i * step);
  const counts = new Array(binCount).fill(0);
  for (const f of fc.features) {
    if (!f.properties) continue;
    const v = Number(f.properties[field]);
    if (!isFinite(v)) continue;
    let idx = Math.floor((v - min) / step);
    if (idx < 0) idx = 0;
    if (idx >= binCount) idx = binCount - 1;
    counts[idx]++;
  }
  return { counts, binEdges: edges };
}

export function SymbologyPanel({ managerRef }: Props) {
  const layers = useCartoStore((s) => s.layers);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const [selectedLayerId, setSelectedLayerId] = useState("");
  const [symbologyType, setSymbologyType] = useState<SymbologyType>("single");
  const [field, setField] = useState("");
  const [rampName, setRampName] = useState("ylorrd");
  const [classes, setClasses] = useState(5);

  const layer = layers.find((l) => l.id === selectedLayerId) ?? layers[0];
  const fields = useMemo(() => {
    if (!layer) return [];
    const keys = new Set<string>();
    for (const f of layer.geojson.features) { if (f.properties) for (const k of Object.keys(f.properties)) keys.add(k); }
    return Array.from(keys).sort();
  }, [layer]);

  const uniqueValues = useMemo(() => { if (!layer || !field) return []; return getUniqueValues(layer.geojson, field).slice(0, 10); }, [layer, field]);
  const numericRange = useMemo(() => { if (!layer || !field) return null; return getNumericRange(layer.geojson, field); }, [layer, field]);

  const histogram = useMemo(() => {
    if (!layer || !field || !numericRange) return null;
    return computeHistogram(layer.geojson, field, numericRange.min, numericRange.max, 16);
  }, [layer, field, numericRange]);

  const classBreaks = useMemo(() => {
    if (!numericRange) return [];
    return classifyEqual(numericRange.min, numericRange.max, classes);
  }, [numericRange, classes]);

  const legend = useMemo(() => {
    if (!layer) return [];
    return buildSymbologyLegend(layer, { type: symbologyType, field, colorRamp: COLOR_RAMPS[rampName], classes });
  }, [layer, symbologyType, field, rampName, classes]);

  function handleApply() {
    if (!layer) { pushToast("warning", "Aucune couche sélectionnée."); return; }
    if (symbologyType !== "single" && !field) { pushToast("warning", "Sélectionnez un champ attributaire."); return; }
    const config: SymbologyConfig = { type: symbologyType, field, colorRamp: COLOR_RAMPS[rampName], classes };
    const styleFunc = buildSymbologyStyle(layer, config);
    const mgr = managerRef.current;
    if (mgr) {
      const leafletLayer = (mgr as any).layerMap?.get(layer.id);
      if (leafletLayer) {
        leafletLayer.setStyle(styleFunc);
        pushToast("success", `Symbologie « ${symbologyType} » appliquée à ${layer.name}.`);
        setStatus(`Symbologie appliquée : ${symbologyType} sur ${field || "toutes entités"}.`);
      } else { pushToast("error", "Couche introuvable sur la carte."); }
    }
  }

  function handleReset() {
    if (!layer) return;
    const mgr = managerRef.current;
    if (mgr) {
      const leafletLayer = (mgr as any).layerMap?.get(layer.id);
      if (leafletLayer) {
        leafletLayer.setStyle({ color: layer.color, weight: 2, fillOpacity: 0.18 });
        pushToast("info", "Symbologie réinitialisée.");
        setSymbologyType("single");
      }
    }
  }

  if (layers.length === 0) {
    return (<Panel title="Symbologie avancée" description="Catégorisé, gradué, carte de chaleur" icon={<Palette className="h-3.5 w-3.5" />}><p className="text-[11px] text-muted-foreground text-center py-2">Aucune couche chargée.</p></Panel>);
  }

  return (
    <Panel title="Symbologie avancée" description="Style catégorisé, gradué ou carte de chaleur (type QGIS)" icon={<Palette className="h-3.5 w-3.5" />}>
      <div className="flex flex-col gap-2">
        <div>
          <Label htmlFor="sym-layer" className="text-[11px] text-muted-foreground">Couche</Label>
          <Select value={selectedLayerId || layers[0]?.id || ""} onValueChange={setSelectedLayerId}>
            <SelectTrigger id="sym-layer" className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{layers.map((l) => <SelectItem key={l.id} value={l.id} className="text-xs">{l.name} ({l.featureCount})</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="sym-type" className="text-[11px] text-muted-foreground">Type de symbologie</Label>
          <Select value={symbologyType} onValueChange={(v) => setSymbologyType(v as SymbologyType)}>
            <SelectTrigger id="sym-type" className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="single" className="text-xs">Symbole unique</SelectItem>
              <SelectItem value="categorized" className="text-xs">Catégorisé (valeurs uniques)</SelectItem>
              <SelectItem value="graduated" className="text-xs">Gradué (classes numériques)</SelectItem>
              <SelectItem value="heatmap" className="text-xs">Carte de chaleur</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {symbologyType !== "single" && (
          <div>
            <Label htmlFor="sym-field" className="text-[11px] text-muted-foreground">Champ attributaire</Label>
            <Select value={field} onValueChange={setField}>
              <SelectTrigger id="sym-field" className="mt-1 h-8 text-xs"><SelectValue placeholder="Sélectionnez un champ" /></SelectTrigger>
              <SelectContent>{fields.map((f) => <SelectItem key={f} value={f} className="text-xs">{f}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )}
        {symbologyType !== "single" && (
          <div>
            <Label htmlFor="sym-ramp" className="text-[11px] text-muted-foreground">Palette de couleurs</Label>
            <Select value={rampName} onValueChange={setRampName}>
              <SelectTrigger id="sym-ramp" className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.keys(COLOR_RAMPS).map((name) => (
                  <SelectItem key={name} value={name} className="text-xs">
                    <div className="flex items-center gap-2"><span>{name}</span><div className="flex">{COLOR_RAMPS[name].slice(0, 5).map((c, i) => <div key={i} className="h-3 w-3" style={{ background: c }} />)}</div></div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {symbologyType === "graduated" && (
          <div>
            <Label htmlFor="sym-classes" className="text-[11px] text-muted-foreground">Nombre de classes</Label>
            <Select value={String(classes)} onValueChange={(v) => setClasses(parseInt(v))}>
              <SelectTrigger id="sym-classes" className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{[3, 4, 5, 7, 10].map((n) => <SelectItem key={n} value={String(n)} className="text-xs">{n} classes</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )}
        {symbologyType === "categorized" && uniqueValues.length > 0 && (
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] font-medium text-muted-foreground mb-1">Valeurs uniques détectées ({uniqueValues.length}{uniqueValues.length >= 10 ? "+" : ""})</p>
            <div className="flex flex-wrap gap-1">
              {uniqueValues.map((v, i) => <span key={i} className="rounded px-1 py-0.5 text-[9px] font-mono text-white" style={{ background: (COLOR_RAMPS[rampName] || COLOR_RAMPS.set1)[i % (COLOR_RAMPS[rampName]?.length || 8)] }}>{String(v).slice(0, 15)}</span>)}
            </div>
          </div>
        )}
        {symbologyType === "graduated" && numericRange && (
          <div className="rounded-md border bg-muted/30 p-2"><p className="text-[10px] font-medium text-muted-foreground">Plage : {numericRange.min.toFixed(2)} → {numericRange.max.toFixed(2)}</p><p className="text-[10px] text-muted-foreground">{classes} classes d'intervalle égal</p></div>
        )}
        {symbologyType === "graduated" && histogram && (
          <HistogramChart
            counts={histogram.counts}
            binEdges={histogram.binEdges}
            breaks={classBreaks}
            ramp={COLOR_RAMPS[rampName]}
          />
        )}
        {legend.length > 0 && (
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] font-medium text-muted-foreground mb-1">Aperçu légende</p>
            <div className="flex flex-col gap-0.5">
              {legend.slice(0, 8).map((item, i) => <div key={i} className="flex items-center gap-1.5"><div className="h-3 w-3 rounded-sm shrink-0" style={{ background: item.color }} /><span className="text-[10px] truncate">{item.label}</span></div>)}
              {legend.length > 8 && <span className="text-[9px] text-muted-foreground">+ {legend.length - 8} autres</span>}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="default" className="h-8 gap-1.5 text-xs" onClick={handleApply} disabled={symbologyType !== "single" && !field}><Eye className="h-3.5 w-3.5" />Appliquer</Button>
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={handleReset}><RefreshCw className="h-3.5 w-3.5" />Réinitialiser</Button>
        </div>
      </div>
    </Panel>
  );
}

/** Compact SVG histogram with class-break lines overlaid. */
function HistogramChart({
  counts,
  binEdges,
  breaks,
  ramp,
}: {
  counts: number[];
  binEdges: number[];
  breaks: number[];
  ramp: string[];
}) {
  const W = 240;
  const H = 80;
  const padX = 28;
  const padY = 14;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;
  const max = Math.max(1, ...counts);
  const range = Math.max(1e-9, binEdges[binEdges.length - 1] - binEdges[0]);
  const barW = innerW / counts.length;
  const barGap = Math.max(0.5, barW * 0.1);

  // Map a value in [min,max] to an x position
  const xOf = (v: number) => padX + ((v - binEdges[0]) / range) * innerW;

  const minLabel = Number(binEdges[0].toFixed(2));
  const maxLabel = Number(binEdges[binEdges.length - 1].toFixed(2));

  return (
    <div className="rounded-md border bg-muted/30 p-2">
      <div className="flex items-center gap-1.5 mb-1">
        <BarChart3 className="h-3 w-3 text-muted-foreground" />
        <p className="text-[10px] font-medium text-muted-foreground">
          Distribution · {counts.reduce((a, b) => a + b, 0)} entités · 16 bins
        </p>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="overflow-visible" role="img" aria-label="Histogramme de distribution des valeurs">
        {/* Y axis baseline */}
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="rgba(100,116,139,0.6)" strokeWidth="0.5" />
        <line x1={padX} y1={padY} x2={padX} y2={H - padY} stroke="rgba(100,116,139,0.6)" strokeWidth="0.5" />

        {/* Bars */}
        {counts.map((c, i) => {
          const h = (c / max) * innerH;
          const x = padX + i * barW + barGap / 2;
          const y = H - padY - h;
          const w = Math.max(0.5, barW - barGap);
          const colorIdx = Math.min(
            ramp.length - 1,
            Math.floor((i / Math.max(1, counts.length - 1)) * ramp.length)
          );
          const fill = ramp[colorIdx] || "#94a3b8";
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={w}
              height={Math.max(0, h)}
              fill={fill}
              fillOpacity={0.85}
              stroke="rgba(15,23,42,0.25)"
              strokeWidth={0.3}
            />
          );
        })}

        {/* Class break lines */}
        {breaks.slice(1, -1).map((b, i) => (
          <g key={i}>
            <line
              x1={xOf(b)}
              y1={padY - 2}
              x2={xOf(b)}
              y2={H - padY}
              stroke="#ef4444"
              strokeWidth={1}
              strokeDasharray="2,2"
            />
          </g>
        ))}

        {/* X axis labels */}
        <text x={padX} y={H - 3} fontSize={7} fill="#64748b" textAnchor="start" fontFamily="ui-monospace, monospace">
          {minLabel}
        </text>
        <text x={W - padX} y={H - 3} fontSize={7} fill="#64748b" textAnchor="end" fontFamily="ui-monospace, monospace">
          {maxLabel}
        </text>

        {/* Y max label */}
        <text x={padX - 2} y={padY + 3} fontSize={7} fill="#64748b" textAnchor="end" fontFamily="ui-monospace, monospace">
          {max}
        </text>
      </svg>
      <div className="mt-1 flex items-center gap-3">
        <span className="flex items-center gap-1 text-[9px] text-muted-foreground">
          <span className="inline-block w-2 h-2 rounded-sm" style={{ background: ramp[Math.floor(ramp.length / 2)] || "#94a3b8" }} />
          bins
        </span>
        <span className="flex items-center gap-1 text-[9px] text-muted-foreground">
          <span className="inline-block w-3 h-[1.5px] border-t border-dashed border-red-500" />
          limites de classes ({breaks.length - 1})
        </span>
      </div>
    </div>
  );
}
