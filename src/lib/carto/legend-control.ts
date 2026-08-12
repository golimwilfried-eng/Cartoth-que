"use client";

import L from "leaflet";
import { useCartoStore } from "@/lib/store/carto-store";
import type { CartoLayer } from "@/lib/carto/types";

interface LegendControlOptions {
  position?: "bottomright" | "bottomleft" | "topright" | "topleft";
}

/**
 * Dynamic legend control for Leaflet.
 * Shows visible layers with their colors in real-time.
 *
 * Extends L.Control so that .addTo(map) and proper positioning are inherited
 * from Leaflet's control framework.
 */
export class LegendControl extends L.Control {
  private container: HTMLDivElement | null = null;
  private map: L.Map | null = null;
  private currentLayers: CartoLayer[] = [];
  private unsubscribe: (() => void) | null = null;
  /** Track visibility so the legend can be toggled without removing it. */
  private visible: boolean = true;

  constructor(opts: LegendControlOptions = {}) {
    super({ position: opts.position || "bottomleft" });
  }

  onAdd(map: L.Map): HTMLElement {
    this.map = map;
    this.container = document.createElement("div");
    this.container.className = "leaflet-control-legend";
    this.container.style.cssText = `
      background: rgba(255, 255, 255, 0.92);
      backdrop-filter: blur(8px);
      border-radius: 6px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
      padding: 8px 12px;
      font-family: system-ui, sans-serif;
      font-size: 11px;
      max-width: 220px;
      max-height: 300px;
      overflow-y: auto;
      border: 1px solid rgba(0,0,0,0.08);
    `;

    // Subscribe to layer changes only (not every store mutation — e.g. mouse
    // coordinates or zoom level change far more often and would otherwise
    // force a needless legend DOM rebuild on every pan/zoom).
    this.unsubscribe = useCartoStore.subscribe((state, prevState) => {
      if (state.layers !== prevState.layers) {
        this.update(state.layers.filter((l: CartoLayer) => l.visible));
      }
    });

    // Initial render
    const state = useCartoStore.getState();
    this.update(state.layers.filter((l: CartoLayer) => l.visible));

    return this.container;
  }

  onRemove(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.container = null;
    this.map = null;
  }

  /** Toggle visibility and return the new state. */
  toggleVisible(): boolean {
    this.visible = !this.visible;
    if (this.container) {
      this.container.style.display = this.visible ? "block" : "none";
    }
    return this.visible;
  }

  private update(layers: CartoLayer[]) {
    if (!this.container) return;
    this.currentLayers = layers;

    if (!this.visible || layers.length === 0) {
      this.container.style.display = "none";
      return;
    }

    this.container.style.display = "block";

    let html = '<div style="font-weight:600;margin-bottom:4px;color:#1e293b">Légende</div>';
    html += '<div style="display:flex;flex-direction:column;gap:3px">';

    for (const layer of layers) {
      const name = layer.name.length > 25 ? layer.name.slice(0, 22) + "…" : layer.name;
      html += `
        <div style="display:flex;align-items:center;gap:6px">
          <span style="display:inline-block;width:14px;height:14px;border-radius:2px;background:${layer.color};border:1px solid rgba(0,0,0,0.15);flex-shrink:0"></span>
          <span style="color:#374151;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${layer.name}">${name}</span>
          <span style="color:#9ca3af;font-size:9px;margin-left:auto;flex-shrink:0">${layer.featureCount}</span>
        </div>
      `;
    }

    html += '</div>';
    this.container.innerHTML = html;
  }
}
