"use client";

import { type RefObject, useState, useMemo } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import { Tag, Eye, EyeOff, RefreshCw } from "lucide-react";

interface Props { managerRef: RefObject<any>; }

export function LabelingPanel({ managerRef }: Props) {
  const layers = useCartoStore((s) => s.layers);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);
  const [selectedLayerId, setSelectedLayerId] = useState("");
  const [labelField, setLabelField] = useState("");
  const [fontSize, setFontSize] = useState(11);
  const [labelColor, setLabelColor] = useState("#1e293b");
  const [showLabels, setShowLabels] = useState(true);

  const layer = layers.find((l) => l.id === selectedLayerId) ?? layers[0];
  const fields = useMemo(() => {
    if (!layer) return [];
    const keys = new Set<string>();
    for (const f of layer.geojson.features) { if (f.properties) for (const k of Object.keys(f.properties)) keys.add(k); }
    return Array.from(keys).sort();
  }, [layer]);

  function handleApplyLabels() {
    if (!layer) { pushToast("warning", "Aucune couche sélectionnée."); return; }
    if (!labelField) { pushToast("warning", "Sélectionnez un champ."); return; }
    const mgr = managerRef.current;
    if (!mgr) { pushToast("error", "Manager non initialisé."); return; }
    const leafletLayer = (mgr as any).layerMap?.get(layer.id);
    if (!leafletLayer) { pushToast("error", "Couche introuvable sur la carte."); return; }

    leafletLayer.eachLayer((subLayer: any) => {
      const feature = subLayer.feature;
      if (feature && feature.properties && feature.properties[labelField] !== undefined) {
        const text = String(feature.properties[labelField]);
        if (showLabels) {
          subLayer.bindTooltip(text, { permanent: true, direction: "center", className: "feature-label", opacity: 1 });
        } else { subLayer.unbindTooltip(); }
      }
    });

    if (showLabels) {
      const styleId = `label-style-${layer.id}`;
      let styleEl = document.getElementById(styleId);
      if (!styleEl) { styleEl = document.createElement("style"); styleEl.id = styleId; document.head.appendChild(styleEl); }
      styleEl.textContent = `.feature-label{background:rgba(255,255,255,0.85)!important;border:1px solid rgba(0,0,0,0.15)!important;border-radius:3px!important;padding:1px 4px!important;font-size:${fontSize}px!important;color:${labelColor}!important;font-weight:500!important;box-shadow:0 1px 2px rgba(0,0,0,0.1)!important;white-space:nowrap!important;}`;
    } else {
      const styleEl = document.getElementById(`label-style-${layer.id}`);
      if (styleEl) styleEl.remove();
    }
    pushToast("success", `Étiquettes appliquées sur « ${labelField} » pour ${layer.name}.`);
    setStatus(`Étiquettes: ${showLabels ? "activées" : "désactivées"} sur ${layer.name}.`);
  }

  function handleRemoveLabels() {
    if (!layer) return;
    const mgr = managerRef.current;
    if (!mgr) return;
    const leafletLayer = (mgr as any).layerMap?.get(layer.id);
    if (leafletLayer) leafletLayer.eachLayer((subLayer: any) => subLayer.unbindTooltip());
    const styleEl = document.getElementById(`label-style-${layer.id}`);
    if (styleEl) styleEl.remove();
    setShowLabels(false);
    pushToast("info", "Étiquettes supprimées.");
  }

  if (layers.length === 0) return (<Panel title="Étiquetage" description="Afficher les attributs sur la carte" icon={<Tag className="h-3.5 w-3.5" />}><p className="text-[11px] text-muted-foreground text-center py-2">Aucune couche chargée.</p></Panel>);

  return (
    <Panel title="Étiquetage" description="Afficher les valeurs d'attribut comme étiquettes sur la carte" icon={<Tag className="h-3.5 w-3.5" />}>
      <div className="flex flex-col gap-2">
        <div>
          <Label htmlFor="lbl-layer" className="text-[11px] text-muted-foreground">Couche</Label>
          <Select value={selectedLayerId || layers[0]?.id || ""} onValueChange={setSelectedLayerId}>
            <SelectTrigger id="lbl-layer" className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{layers.map((l) => <SelectItem key={l.id} value={l.id} className="text-xs">{l.name} ({l.featureCount})</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="lbl-field" className="text-[11px] text-muted-foreground">Champ à afficher</Label>
          <Select value={labelField} onValueChange={setLabelField}>
            <SelectTrigger id="lbl-field" className="mt-1 h-8 text-xs"><SelectValue placeholder="Sélectionnez un champ" /></SelectTrigger>
            <SelectContent>{fields.map((f) => <SelectItem key={f} value={f} className="text-xs">{f}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-[11px] text-muted-foreground">Taille ({fontSize}px)</Label>
            <Slider value={[fontSize]} onValueChange={(v) => setFontSize(v[0])} min={8} max={20} step={1} className="mt-2" />
          </div>
          <div>
            <Label className="text-[11px] text-muted-foreground">Couleur</Label>
            <input type="color" value={labelColor} onChange={(e) => setLabelColor(e.target.value)} className="mt-1 h-8 w-full cursor-pointer rounded border-0 bg-transparent p-0" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="default" className="h-8 gap-1.5 text-xs" onClick={handleApplyLabels} disabled={!labelField}><Eye className="h-3.5 w-3.5" />Appliquer</Button>
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={handleRemoveLabels}><RefreshCw className="h-3.5 w-3.5" />Retirer</Button>
        </div>
      </div>
    </Panel>
  );
}
