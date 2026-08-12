"use client";

import { useEffect, useRef, useState } from "react";
import { LeafletManager } from "@/lib/carto/leaflet-manager";
import { useCartoStore } from "@/lib/store/carto-store";
import { formatArea } from "@/lib/carto/geojson-utils";

/**
 * Hook that wires a LeafletManager instance to the Zustand store.
 * Returns a ref to attach to the map container div, and the manager
 * instance (once initialised).
 */
export function useCartoManager() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<LeafletManager | null>(null);
  const [ready, setReady] = useState(false);

  // Keep latest layer snapshot for the manager to read when needed
  const layersRef = useRef(useCartoStore.getState().layers);
  useEffect(() => {
    const unsub = useCartoStore.subscribe((s) => {
      layersRef.current = s.layers;
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!containerRef.current || managerRef.current) return;

    const mgr = new LeafletManager(containerRef.current, {
      onEvent: (e) => {
        const store = useCartoStore.getState();
        switch (e.type) {
          case "zone-created":
          case "zone-edited": {
            const p = e.payload;
            store.setZone({
              bbox: p.bbox,
              type: p.type,
              ring: p.ring,
              areaM2: p.areaM2,
            });
            if (p.areaM2 != null) {
              store.pushToast(
                "success",
                `Zone d'étude définie — ${formatArea(p.areaM2)}`
              );
            }
            break;
          }
          case "zone-deleted":
            store.setZone({
              bbox: null,
              type: null,
              ring: null,
              areaM2: null,
            });
            store.setFilterByPolygon(false);
            break;
          case "measure-created":
            store.bumpMeasureCount();
            store.pushToast("info", `Distance : ${e.payload.text}`);
            break;
          case "measure-cleared":
            store.clearMeasures();
            break;
          case "cursor-move":
            store.setCursorCoords(e.payload.text);
            break;
          case "zoom-change":
            store.setCurrentZoom(e.payload.zoom);
            break;
          case "layer-click":
            // Annotation feature was created — push to store
            if (e.payload?.kind?.startsWith("annotation")) {
              store.addAnnotation(e.payload.feature);
            }
            break;
        }
      },
    });

    managerRef.current = mgr;
    setReady(true);

    return () => {
      mgr.destroy();
      managerRef.current = null;
      setReady(false);
    };
  }, []);

  // Sync base layer changes
  useEffect(() => {
    if (!ready) return;
    const unsub = useCartoStore.subscribe((s, prev) => {
      if (s.baseLayer !== prev.baseLayer) {
        managerRef.current?.setBaseLayer(s.baseLayer);
      }
    });
    return unsub;
  }, [ready]);

  // Sync layer add/remove/visibility/color
  useEffect(() => {
    if (!ready) return;
    const unsub = useCartoStore.subscribe((s, prev) => {
      const mgr = managerRef.current;
      if (!mgr) return;

      // detect additions
      for (const layer of s.layers) {
        const old = prev.layers.find((l) => l.id === layer.id);
        if (!old) {
          mgr.addLayer(layer);
          continue;
        }
        if (old.visible !== layer.visible) {
          mgr.setLayerVisibility(layer.id, layer.visible);
        }
        if (old.color !== layer.color) {
          mgr.setLayerColor(layer.id, layer.color, layer);
        }
      }
      // detect removals
      for (const old of prev.layers) {
        if (!s.layers.find((l) => l.id === old.id)) {
          mgr.removeLayer(old.id);
        }
      }
    });
    return unsub;
  }, [ready]);

  // Sync annotation tool / color / text changes
  useEffect(() => {
    if (!ready) return;
    const unsub = useCartoStore.subscribe((s, prev) => {
      const mgr = managerRef.current;
      if (!mgr) return;
      if (
        s.annotationTool !== prev.annotationTool ||
        s.annotationColor !== prev.annotationColor ||
        s.annotationText !== prev.annotationText
      ) {
        mgr.setAnnotationTool(
          s.annotationTool,
          s.annotationColor,
          s.annotationText
        );
      }
      // clear annotations on demand
      if (s.annotations.features.length === 0 && prev.annotations.features.length > 0) {
        mgr.clearAnnotations();
      }
    });
    return unsub;
  }, [ready]);

  // Sync image filter changes
  useEffect(() => {
    if (!ready) return;
    const unsub = useCartoStore.subscribe((s, prev) => {
      if (s.imageFilter !== prev.imageFilter) {
        managerRef.current?.setImageFilter(s.imageFilter);
      }
    });
    return unsub;
  }, [ready]);

  return { containerRef, managerRef, ready };
}
