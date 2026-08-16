// ============================================================
// LeafletManager — imperative wrapper around Leaflet & Leaflet.draw
// ------------------------------------------------------------
// React components never touch the Leaflet map directly.
// They call methods on this manager and subscribe to its events.
// This isolates all the imperative draw/measure/layer logic.
// ============================================================

"use client";

import L from "leaflet";
import "leaflet-draw";
import "leaflet-geometryutil";
import "leaflet-minimap";
import osmtogeojson from "osmtogeojson";
import {
  BASE_LAYERS,
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  type BaseLayerKey,
  type CartoLayer,
  type ImageFilterConfig,
  type AnnotationTool,
} from "@/lib/carto/types";
import {
  formatArea,
  formatDistance,
  geodesicArea,
  filterFeaturesByPolygon,
  polylineDistance,
} from "@/lib/carto/geojson-utils";
import { HYDRO_PALETTE, HYDRO_WIDTH } from "@/lib/carto/hydrology";
import { applyFilter } from "@/lib/carto/image-processing";
import { LegendControl } from "@/lib/carto/legend-control";

// Fix default icon paths (Leaflet's defaults break under bundlers)
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

export interface ManagerEvent {
  type:
    | "zone-created"
    | "zone-edited"
    | "zone-deleted"
    | "measure-created"
    | "measure-cleared"
    | "cursor-move"
    | "zoom-change"
    | "layer-click";
  payload?: any;
}

export interface ManagerListeners {
  onEvent?: (e: ManagerEvent) => void;
}

interface DrawnZoneState {
  layer: L.Layer | null;
  type: "rectangle" | "polygon" | null;
  bbox: [number, number, number, number] | null;
  ring: { lat: number; lng: number }[] | null;
  areaM2: number | null;
}

export class LeafletManager {
  private map: L.Map;
  private baseLayerInstance: L.TileLayer;
  private baseLayerKey: BaseLayerKey = "osm";
  private listeners: ManagerListeners = {};

  // zone drawing
  private zoneFeatureGroup: L.FeatureGroup;
  private zoneDrawControl: L.Control.Draw;
  private zoneState: DrawnZoneState = {
    layer: null,
    type: null,
    bbox: null,
    ring: null,
    areaM2: null,
  };

  // measurement drawing
  private measureFeatureGroup: L.FeatureGroup;
  private measureDrawControl: L.Control.Draw;
  private measureControlOnMap = false;
  private zoneControlOnMap = false;

  // search marker
  private searchMarker: L.Marker | null = null;

  // loaded layers (mirror of the React state)
  public layerMap = new Map<string, L.GeoJSON>();

  // scale control
  private scaleControl: L.Control.Scale;
  private legendControl: LegendControl | null = null;
  private legendVisible: boolean = true;

  // annotations (freehand drawing — separate from zone/measure)
  private annotationFeatureGroup: L.FeatureGroup;
  private annotationDrawControl: L.Control.Draw | null = null;
  private currentAnnotationTool: AnnotationTool = "none";
  private annotationColor: string = "#c0392b";
  private annotationText: string = "";
  private mapClickHandler: ((e: L.LeafletMouseEvent) => void) | null = null;

  // image processing (tile filter)
  private imageFilterConfig: ImageFilterConfig = {
    filter: "none",
    intensity: 0.8,
    enabled: false,
  };

  // mini-map (overview) control
  private miniMap: any = null;

  constructor(container: HTMLElement, listeners: ManagerListeners = {}) {
    this.listeners = listeners;

    this.map = L.map(container, {
      zoomControl: true,
      preferCanvas: true,
    }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

    this.baseLayerInstance = L.tileLayer(
      BASE_LAYERS.osm.url,
      {
        attribution: BASE_LAYERS.osm.attribution,
        maxZoom: BASE_LAYERS.osm.maxZoom,
        crossOrigin: true,
      }
    ).addTo(this.map);

    this.scaleControl = L.control.scale({
      metric: true,
      imperial: false,
      position: "bottomleft",
    });
    this.scaleControl.addTo(this.map);

    // ----- Dynamic legend (bottomleft, leaves bottomright free for MiniMap) -----
    this.legendControl = new LegendControl({ position: "bottomleft" });
    try {
      this.legendControl.addTo(this.map);
    } catch (e) {
      console.error("Legend control failed to initialize:", e);
    }

    // ----- Mini-map (overview) -----
    // leaflet-minimap attaches L.Control.MiniMap when imported as a side-effect.
    try {
      const miniLayer = L.tileLayer(BASE_LAYERS.osm.url, {
        attribution: BASE_LAYERS.osm.attribution,
        maxZoom: BASE_LAYERS.osm.maxZoom,
      });
      const MiniMapCtor =
        (L as any).Control?.MiniMap ||
        (typeof window !== "undefined" ? (window as any).L?.Control?.MiniMap : undefined);
      if (MiniMapCtor) {
        this.miniMap = new MiniMapCtor(miniLayer, {
          position: "bottomright",
          width: 160,
          height: 120,
          toggleDisplay: true,
          minimized: false,
          aimingRectOptions: { color: "#047857", weight: 2, fillOpacity: 0.08 },
          shadowRectOptions: { color: "#94a3b8", weight: 1, fillOpacity: 0.05 },
          strings: { hideText: "Masquer la mini-carte", showText: "Afficher la mini-carte" },
        });
        this.miniMap.addTo(this.map);
      } else {
        console.warn("MiniMap plugin not available on L.Control");
      }
    } catch (e) {
      console.error("MiniMap control failed to initialize:", e);
    }

    // ----- Zone drawing (rectangle + polygon) -----
    this.zoneFeatureGroup = new L.FeatureGroup();
    this.map.addLayer(this.zoneFeatureGroup);

    this.zoneDrawControl = new L.Control.Draw({
      position: "topleft",
      draw: {
        rectangle: {
          shapeOptions: {
            color: "#27ae60",
            weight: 2,
            fillOpacity: 0.1,
          },
          showArea: true,
        },
        polygon: {
          allowIntersection: false,
          showArea: true,
          shapeOptions: {
            color: "#27ae60",
            weight: 2,
            fillOpacity: 0.1,
          },
        },
        circle: false,
        marker: false,
        polyline: false,
        circlemarker: false,
      },
      edit: {
        featureGroup: this.zoneFeatureGroup,
      },
    });
    this.map.addControl(this.zoneDrawControl);
    this.zoneControlOnMap = true;

    // ----- Measurement (polyline only) -----
    this.measureFeatureGroup = new L.FeatureGroup();
    this.map.addLayer(this.measureFeatureGroup);

    this.measureDrawControl = new L.Control.Draw({
      position: "topright",
      draw: {
        polyline: {
          showLength: true,
          metric: true,
          shapeOptions: { color: "#2980b9", weight: 3 },
        },
        polygon: {
          showArea: true,
          shapeOptions: { color: "#8e44ad", weight: 2, fillOpacity: 0.1 },
        },
        rectangle: false,
        circle: false,
        marker: false,
        circlemarker: false,
      },
      edit: {
        featureGroup: this.measureFeatureGroup,
        remove: true,
      },
    });
    this.map.addControl(this.measureDrawControl);
    this.measureControlOnMap = true;

    // ----- Annotations (markers, circles, freehand) -----
    this.annotationFeatureGroup = new L.FeatureGroup();
    this.map.addLayer(this.annotationFeatureGroup);

    // ----- Wire up events -----
    this.map.on(L.Draw.Event.CREATED, this.handleDrawCreated);
    this.map.on(L.Draw.Event.EDITED, this.handleDrawEdited);
    this.map.on(L.Draw.Event.DELETED, this.handleDrawDeleted);
    this.map.on("mousemove", this.handleMouseMove);
    this.map.on("zoomend", this.handleZoomChange);
    this.map.on("contextmenu", this.handleReverseGeocode);

    // Force layout once on next tick (handles container resize)
    setTimeout(() => this.map.invalidateSize(), 50);
  }

  // ---------- event handlers ----------
  private emit(e: ManagerEvent) {
    this.listeners.onEvent?.(e);
  }

  private handleDrawCreated = (e: L.LeafletEvent) => {
    const ev = e as L.DrawEvents.Created;
    const layer = ev.layer;
    const layerType = ev.layerType;

    // Distinguish zone polygons (green: #27ae60) from measure polygons (purple:
    // #8e44ad) and from annotation polygons (annotationColor / dashed boundary
    // style, freely chosen by the user via a color picker).
    // IMPORTANT: the annotation tool's color is user-selectable, so it can
    // coincide with the fixed zone/measure colors — the color check alone is
    // not reliable. The currently active annotation tool (state we control)
    // always takes priority over the color heuristic.
    const layerColor = (layer as any).options?.color as string | undefined;
    const isAnnotationPolygon =
      layerType === "polygon" && this.currentAnnotationTool === "boundary-polygon";
    const isZonePolygon =
      layerType === "polygon" && !isAnnotationPolygon && layerColor === ZONE_DRAW_COLOR;
    const isMeasurePolygon =
      layerType === "polygon" && !isAnnotationPolygon && layerColor === MEASURE_POLYGON_COLOR;
    const isMeasurePolyline =
      layerType === "polyline" && layerColor === MEASURE_POLYLINE_COLOR;

    if (layerType === "rectangle" || isZonePolygon) {
      // Zone creation (rectangle from zone control, polygon from zone control)
      this.zoneFeatureGroup.clearLayers();
      this.zoneFeatureGroup.addLayer(layer);
      this.updateZoneState(layer, layerType === "rectangle" ? "rectangle" : "polygon");
      this.emit({
        type: "zone-created",
        payload: { ...this.zoneState },
      });
    } else if (isMeasurePolygon) {
      // Area measurement (polygon drawn with measure control at top-right)
      this.measureFeatureGroup.addLayer(layer);
      const latlngs = (layer as L.Polygon).getLatLngs()[0] as L.LatLng[];
      const ring = latlngs.map((p) => ({ lat: p.lat, lng: p.lng }));
      const area = geodesicArea(ring);
      const areaText = formatArea(area);
      (layer as L.Polygon)
        .bindPopup("📐 Surface : <b>" + areaText + "</b>")
        .openPopup();
      this.emit({ type: "measure-created", payload: { distance: area, text: areaText } });
    } else if (layerType === "polyline") {
      // Polyline → either annotation (freehand / boundary-polyline) or distance measure.
      if (this.currentAnnotationTool === "freehand" ||
          this.currentAnnotationTool === "boundary-polyline") {
        // Annotation polyline
        this.annotationFeatureGroup.addLayer(layer);
        this.captureAnnotationFromDraw(layer, layerType);
      } else if (isMeasurePolyline) {
        // Distance measurement
        this.measureFeatureGroup.addLayer(layer);
        const latlngs = (layer as L.Polyline).getLatLngs() as L.LatLng[];
        const d = polylineDistance(latlngs.map((p) => ({ lat: p.lat, lng: p.lng })));
        const text = formatDistance(d);
        (layer as L.Polyline)
          .bindPopup("📏 Distance : <b>" + text + "</b>")
          .openPopup();
        this.emit({ type: "measure-created", payload: { distance: d, text } });
      } else {
        // Fallback: treat unknown polyline as a measurement (defensive)
        this.measureFeatureGroup.addLayer(layer);
        const latlngs = (layer as L.Polyline).getLatLngs() as L.LatLng[];
        const d = polylineDistance(latlngs.map((p) => ({ lat: p.lat, lng: p.lng })));
        const text = formatDistance(d);
        (layer as L.Polyline)
          .bindPopup("📏 Distance : <b>" + text + "</b>")
          .openPopup();
        this.emit({ type: "measure-created", payload: { distance: d, text } });
      }
    } else if (layerType === "circle") {
      // Annotation circle
      this.annotationFeatureGroup.addLayer(layer);
      this.captureAnnotationFromDraw(layer, layerType);
    } else if (layerType === "polygon") {
      // Annotation polygon (boundary-polygon tool) — dashed shape with annotation color
      this.annotationFeatureGroup.addLayer(layer);
      this.captureAnnotationFromDraw(layer, layerType);
    } else if (layerType === "marker") {
      // Annotation marker (drawn via Draw control — rare path)
      this.annotationFeatureGroup.addLayer(layer);
      this.captureAnnotationFromDraw(layer, layerType);
    }
  };

  private handleDrawEdited = (e: L.LeafletEvent) => {
    const ev = e as L.DrawEvents.Edited;
    ev.layers.eachLayer((layer) => {
      if (this.zoneFeatureGroup.hasLayer(layer)) {
        this.updateZoneState(
          layer,
          this.zoneState.type || "polygon"
        );
        this.emit({ type: "zone-edited", payload: { ...this.zoneState } });
      } else if (this.measureFeatureGroup.hasLayer(layer)) {
        const latlngs = (layer as L.Polyline).getLatLngs() as L.LatLng[];
        const d = polylineDistance(
          latlngs.map((p) => ({ lat: p.lat, lng: p.lng }))
        );
        (layer as L.Polyline).setPopupContent(
          "📏 Distance : <b>" + formatDistance(d) + "</b>"
        );
      }
    });
  };

  private handleDrawDeleted = (e: L.LeafletEvent) => {
    const ev = e as L.DrawEvents.Deleted;
    let zoneDeleted = false;
    ev.layers.eachLayer((layer) => {
      if (this.zoneFeatureGroup.hasLayer(layer)) {
        zoneDeleted = true;
      }
    });
    if (zoneDeleted) {
      this.zoneState = {
        layer: null,
        type: null,
        bbox: null,
        ring: null,
        areaM2: null,
      };
      this.emit({ type: "zone-deleted" });
    }
    // measurement deletions are silent
  };

  private handleMouseMove = (e: L.LeafletMouseEvent) => {
    const text =
      "Lat " + e.latlng.lat.toFixed(5) + "  |  Lon " + e.latlng.lng.toFixed(5);
    this.emit({ type: "cursor-move", payload: { text } });
  };

  private handleZoomChange = () => {
    const zoom = this.map.getZoom();
    this.emit({ type: "zoom-change", payload: { zoom } });
  };

  private reverseGeocodingInProgress = false;
  private handleReverseGeocode = async (e: L.LeafletMouseEvent) => {
    if (this.reverseGeocodingInProgress) return;
    if (this.currentAnnotationTool !== "none") return;
    this.reverseGeocodingInProgress = true;
    const lat = e.latlng.lat;
    const lng = e.latlng.lng;
    const popup = L.popup()
      .setLatLng(e.latlng)
      .setContent(`<div style="font-size:12px">⏳ Recherche du lieu…<br><span style="color:#888">${lat.toFixed(5)}, ${lng.toFixed(5)}</span></div>`)
      .openOn(this.map);
    try {
      const res = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const data = await res.json();
        const name = data.displayName || data.name || "Lieu inconnu";
        popup.setContent(`<div style="font-size:12px;max-width:220px"><b>📍 ${name}</b><br><span style="color:#888">${lat.toFixed(5)}, ${lng.toFixed(5)}</span></div>`);
      } else {
        popup.setContent(`<div style="font-size:12px">📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}<br><span style="color:#888">Lieu non identifié</span></div>`);
      }
    } catch {
      popup.setContent(`<div style="font-size:12px">📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}</div>`);
    } finally {
      this.reverseGeocodingInProgress = false;
    }
  };

  private updateZoneState(layer: L.Layer, type: "rectangle" | "polygon") {
    const bounds = (layer as L.Rectangle | L.Polygon).getBounds();
    const bbox: [number, number, number, number] = [
      bounds.getSouth(),
      bounds.getWest(),
      bounds.getNorth(),
      bounds.getEast(),
    ];

    let ring: { lat: number; lng: number }[] | null = null;
    let areaM2: number | null = null;

    if (type === "polygon") {
      const latlngs = (layer as L.Polygon).getLatLngs()[0] as L.LatLng[];
      ring = latlngs.map((p) => ({ lat: p.lat, lng: p.lng }));
      areaM2 = geodesicArea(ring);
    } else if (type === "rectangle") {
      // build a ring from corners for consistency
      const ne = bounds.getNorthEast();
      const sw = bounds.getSouthWest();
      ring = [
        { lat: sw.lat, lng: sw.lng },
        { lat: ne.lat, lng: sw.lng },
        { lat: ne.lat, lng: ne.lng },
        { lat: sw.lat, lng: ne.lng },
      ];
      areaM2 = geodesicArea(ring);
    }

    this.zoneState = { layer, type, bbox, ring, areaM2 };
  }

  // ---------- public API ----------

  setListeners(listeners: ManagerListeners) {
    this.listeners = listeners;
  }

  invalidateSize() {
    this.map.invalidateSize();
  }

  /** Returns the DOM element that hosts the Leaflet map. */
  getContainer(): HTMLElement {
    return this.map.getContainer();
  }

  setBaseLayer(key: BaseLayerKey) {
    if (key === this.baseLayerKey) return;
    this.baseLayerKey = key;
    this.map.removeLayer(this.baseLayerInstance);
    const cfg = BASE_LAYERS[key];
    this.baseLayerInstance = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
      crossOrigin: true,
    }).addTo(this.map);
    // ensure it's the bottom layer
    this.baseLayerInstance.bringToBack();
  }

  async searchPlace(q: string): Promise<{
    lat: number;
    lon: number;
    displayName: string;
  } | null> {
    try {
      const res = await fetch("/api/geocode?q=" + encodeURIComponent(q));
      if (!res.ok) return null;
      const data = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (!Array.isArray(data) || data.length === 0) return null;
      const first = data[0];
      const lat = parseFloat(first.lat);
      const lon = parseFloat(first.lon);
      if (!isFinite(lat) || !isFinite(lon)) return null;
      this.map.setView([lat, lon], 12);
      if (this.searchMarker) this.map.removeLayer(this.searchMarker);
      this.searchMarker = L.marker([lat, lon])
        .addTo(this.map)
        .bindPopup(first.display_name)
        .openPopup();
      return { lat, lon, displayName: first.display_name };
    } catch {
      return null;
    }
  }

  /** Returns the current zone state. */
  getZone() {
    return { ...this.zoneState };
  }

  /** Delete the current zone programmatically. */
  clearZone() {
    this.zoneFeatureGroup.clearLayers();
    this.zoneState = {
      layer: null,
      type: null,
      bbox: null,
      ring: null,
      areaM2: null,
    };
    this.emit({ type: "zone-deleted" });
  }

  clearMeasures() {
    this.measureFeatureGroup.clearLayers();
    this.emit({ type: "measure-cleared" });
  }

  toggleLegend(): boolean {
    if (this.legendControl) {
      this.legendVisible = this.legendControl.toggleVisible();
    } else {
      this.legendVisible = !this.legendVisible;
    }
    return this.legendVisible;
  }

  // ---------- loaded layers ----------

  addLayer(layer: CartoLayer) {
    try {
      const gl = this.buildGeoJSONLayer(layer);
      gl.addTo(this.map);
      this.layerMap.set(layer.id, gl);
    } catch (err) {
      console.error("[manager] addLayer FAILED:", layer.id, err);
    }
  }

  removeLayer(id: string) {
    const l = this.layerMap.get(id);
    if (l) {
      this.map.removeLayer(l);
      this.layerMap.delete(id);
    }
  }

  setLayerVisibility(id: string, visible: boolean) {
    const l = this.layerMap.get(id);
    if (!l) return;
    if (visible) {
      if (!this.map.hasLayer(l)) this.map.addLayer(l);
    } else {
      if (this.map.hasLayer(l)) this.map.removeLayer(l);
    }
  }

  setLayerColor(id: string, color: string, layer: CartoLayer) {
    // rebuild the geoJSON layer with the new color
    const old = this.layerMap.get(id);
    const wasVisible = old ? this.map.hasLayer(old) : true;
    if (old) {
      this.map.removeLayer(old);
      this.layerMap.delete(id);
    }
    const gl = this.buildGeoJSONLayer({ ...layer, color });
    if (wasVisible) gl.addTo(this.map);
    this.layerMap.set(id, gl);
  }

  private buildGeoJSONLayer(layer: CartoLayer): L.GeoJSON {
    const kind = layer.kind ?? "default";
    const baseStyle = layer.style ?? {};

    // Specialized styles per layer kind
    let styleFunc: (feature?: GeoJSON.Feature) => L.PathOptions;

    if (kind === "hydrology") {
      // Hydrology layers style by Strahler order
      styleFunc = (feature) => {
        const order = (feature?.properties as any)?._strahler ?? 1;
        const color =
          (HYDRO_PALETTE as any)[order] ?? layer.color;
        const weight =
          (HYDRO_WIDTH as any)[order] ?? 2;
        return {
          color,
          weight,
          fillOpacity: 0.4,
          opacity: 0.9,
        };
      };
    } else if (kind === "boundary") {
      // Boundary layers use a dashed style
      styleFunc = () => ({
        color: layer.color,
        weight: baseStyle.weight ?? 3,
        fillOpacity: 0.05,
        opacity: 0.9,
        dashArray: "8,4",
      });
    } else if (kind === "buffer") {
      styleFunc = () => ({
        color: layer.color,
        weight: 1,
        fillOpacity: 0.25,
        opacity: 0.6,
        dashArray: "3,3",
      });
    } else if (kind === "heatmap") {
      styleFunc = (feature) => {
        const intensity = (feature?.properties as any)?._intensity ?? 0.5;
        const hue = (1 - intensity) * 60; // 60=yellow, 0=red
        return {
          color: `hsl(${hue}, 80%, 50%)`,
          weight: 0,
          fillOpacity: 0.5 + intensity * 0.4,
          opacity: 0.8,
        };
      };
    } else {
      // default
      styleFunc = () => ({
        color: layer.color,
        weight: baseStyle.weight ?? 2,
        fillOpacity: baseStyle.fillOpacity ?? 0.18,
        opacity: baseStyle.opacity ?? 1.0,
        dashArray: baseStyle.dashArray,
      });
    }

    // Filter out features with invalid geometries to prevent Leaflet crashes
    const validFeatures = (layer.geojson.features || []).filter((f) => {
      if (!f.geometry) return false;
      const g = f.geometry as any;
      if (!g.coordinates) return false;
      if (g.type === "Point") {
        const c = g.coordinates as number[];
        return Array.isArray(c) && c.length >= 2 && isFinite(c[0]) && isFinite(c[1]) && c[0] !== null && c[1] !== null;
      }
      if (g.type === "LineString") {
        const c = g.coordinates as number[][];
        return Array.isArray(c) && c.length >= 2 && c.every((p) => Array.isArray(p) && p.length >= 2 && isFinite(p[0]) && isFinite(p[1]) && p[0] !== null && p[1] !== null);
      }
      if (g.type === "Polygon") {
        const rings = g.coordinates as number[][][];
        return Array.isArray(rings) && rings.length > 0 && Array.isArray(rings[0]) && rings[0].length >= 4;
      }
      if (typeof g.type === "string" && g.type.startsWith("Multi")) {
        return Array.isArray(g.coordinates) && g.coordinates.length > 0;
      }
      return true;
    });

    return L.geoJSON(
      { type: "FeatureCollection", features: validFeatures } as GeoJSON.FeatureCollection,
      {
      style: styleFunc,
      pointToLayer: (f, latlng) => {
        // For hydrology flow arrows
        if (kind === "hydrology" && f.properties?._bearing !== undefined) {
          const bearing = f.properties._bearing as number;
          const order = f.properties._order ?? 1;
          const size = 6 + order * 2;
          return L.marker(latlng, {
            icon: L.divIcon({
              className: "flow-arrow",
              html: `<div style="transform:rotate(${bearing}deg);font-size:${size + 6}px;color:${
                (HYDRO_PALETTE as any)[order] ?? layer.color
              };line-height:1;text-align:center">▶</div>`,
              iconSize: [16, 16],
              iconAnchor: [8, 8],
            }),
          });
        }
        return L.circleMarker(latlng, {
          radius: kind === "annotation" ? 5 : 4,
          color: layer.color,
          fillOpacity: 0.8,
        });
      },
      onEachFeature: (f, lyr) => {
        // Bind tooltips for boundary / annotation labels
        if (
          baseStyle.labelKey &&
          f.properties &&
          (f.properties as any)[baseStyle.labelKey]
        ) {
          lyr.bindTooltip(String((f.properties as any)[baseStyle.labelKey]), {
            permanent: false,
            direction: "top",
            className: "layer-label",
          });
        }
        if (f.properties && Object.keys(f.properties).length) {
          const lines = Object.entries(f.properties)
            .filter(([, v]) => v !== null && v !== undefined && v !== "")
            .map(([k, v]) => `<b>${k}</b> : ${v}`)
            .join("<br>");
          if (lines) {
            lyr.bindPopup(
              `<div style="max-height:240px;overflow:auto;font-size:12px;font-family:ui-sans-serif,system-ui">${lines}</div>`
            );
          }
        }
      },
    });
  }

  fitToLayer(id: string) {
    const l = this.layerMap.get(id);
    if (!l) return;
    try {
      const b = l.getBounds();
      if (b.isValid()) this.map.fitBounds(b, { maxZoom: 14 });
    } catch {
      /* empty layer */
    }
  }

  fitToZone() {
    if (!this.zoneState.bbox) return;
    const [s, w, n, e] = this.zoneState.bbox;
    this.map.fitBounds(
      [
        [s, w],
        [n, e],
      ],
      { maxZoom: 14 }
    );
  }

  /** Convert raw OSM JSON to GeoJSON and optionally filter by polygon zone. */
  processOsmData(
    osmJson: unknown,
    filterPolygon: boolean
  ): GeoJSON.FeatureCollection {
    const gj = osmtogeojson(osmJson) as GeoJSON.FeatureCollection;
    if (
      filterPolygon &&
      this.zoneState.type === "polygon" &&
      this.zoneState.ring
    ) {
      return filterFeaturesByPolygon(gj, this.zoneState.ring);
    }
    return gj;
  }

  /** Get a printable snapshot of the current map view (PNG data URL). */
  getCenterAndZoom() {
    const c = this.map.getCenter();
    const z = this.map.getZoom();
    return { lat: c.lat, lng: c.lng, zoom: z };
  }

  setView(lat: number, lng: number, zoom?: number) {
    this.map.setView([lat, lng], zoom ?? this.map.getZoom());
  }

  // ============================================================
  // Annotations (freehand drawing)
  // ============================================================

  setAnnotationTool(tool: AnnotationTool, color: string, text: string) {
    // Clean up previous tool
    this.disableAnnotationTool();
    this.currentAnnotationTool = tool;
    this.annotationColor = color;
    this.annotationText = text;

    if (tool === "none") {
      // When deactivating annotation tool, re-enable the measure control
      // so measurement polyline tool works again
      return;
    }

    // Remove the zone and measure draw controls temporarily to avoid conflict
    // (multiple Draw controls offering the same shape type at once make it
    // impossible to reliably tell which control produced a given shape).
    if (this.measureDrawControl) {
      this.map.removeControl(this.measureDrawControl);
      this.measureControlOnMap = false;
    }
    if (this.zoneDrawControl) {
      this.map.removeControl(this.zoneDrawControl);
      this.zoneControlOnMap = false;
    }

    // Remove existing annotation draw control if any
    if (this.annotationDrawControl) {
      this.map.removeControl(this.annotationDrawControl);
      this.annotationDrawControl = null;
    }

    // For tools that need click-handling (marker, text), use map click
    if (tool === "marker" || tool === "text") {
      this.mapClickHandler = (e: L.LeafletMouseEvent) => {
        this.handleAnnotationClick(e);
      };
      this.map.on("click", this.mapClickHandler);
      this.map.getContainer().style.cursor = "crosshair";
      return;
    }

    // For circle/polyline/polygon/freehand, set up a Draw control
    const drawOpts: any = {
      position: "bottomleft",
      draw: {} as any,
      edit: { featureGroup: this.annotationFeatureGroup, remove: true },
    };

    if (tool === "circle") {
      drawOpts.draw = {
        circle: {
          shapeOptions: {
            color,
            weight: 2,
            fillOpacity: 0.15,
          },
        },
        polyline: false,
        polygon: false,
        rectangle: false,
        marker: false,
        circlemarker: false,
      };
    } else if (tool === "boundary-polyline") {
      drawOpts.draw = {
        polyline: {
          shapeOptions: { color, weight: 3, dashArray: "8,4" },
          showLength: false,
        },
        polygon: false,
        rectangle: false,
        circle: false,
        marker: false,
        circlemarker: false,
      };
    } else if (tool === "boundary-polygon") {
      drawOpts.draw = {
        polygon: {
          shapeOptions: {
            color,
            weight: 3,
            fillOpacity: 0.08,
            dashArray: "8,4",
          },
        },
        polyline: false,
        rectangle: false,
        circle: false,
        marker: false,
        circlemarker: false,
      };
    } else if (tool === "freehand") {
      // Freehand = polyline that we capture as a freehand path
      drawOpts.draw = {
        polyline: {
          shapeOptions: { color, weight: 4 },
          showLength: false,
        },
        polygon: false,
        rectangle: false,
        circle: false,
        marker: false,
        circlemarker: false,
      };
    }

    this.annotationDrawControl = new L.Control.Draw(drawOpts);
    this.map.addControl(this.annotationDrawControl);
  }

  setAnnotationColor(color: string) {
    this.annotationColor = color;
  }

  setAnnotationText(text: string) {
    this.annotationText = text;
  }

  private disableAnnotationTool() {
    if (this.mapClickHandler) {
      this.map.off("click", this.mapClickHandler);
      this.mapClickHandler = null;
    }
    this.map.getContainer().style.cursor = "";
    if (this.annotationDrawControl) {
      this.map.removeControl(this.annotationDrawControl);
      this.annotationDrawControl = null;
    }
    // Re-enable the zone and measure draw controls when annotation tool is disabled
    if (this.measureDrawControl && !this.measureControlOnMap) {
      this.map.addControl(this.measureDrawControl);
      this.measureControlOnMap = true;
    }
    if (this.zoneDrawControl && !this.zoneControlOnMap) {
      this.map.addControl(this.zoneDrawControl);
      this.zoneControlOnMap = true;
    }
    this.currentAnnotationTool = "none";
  }

  private handleAnnotationClick(e: L.LeafletMouseEvent) {
    const tool = this.currentAnnotationTool;
    if (tool === "marker") {
      const marker = L.marker(e.latlng, {
        icon: L.divIcon({
          className: "annotation-marker",
          html: `<div style="width:14px;height:14px;border-radius:50%;background:${this.annotationColor};border:2px solid white;box-shadow:0 0 3px rgba(0,0,0,0.5)"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        }),
      }).addTo(this.annotationFeatureGroup);
      marker.bindPopup(
        `<div style="font-size:12px"><b>Point</b><br>Lat: ${e.latlng.lat.toFixed(5)}<br>Lon: ${e.latlng.lng.toFixed(5)}</div>`
      );
      this.emit({
        type: "layer-click",
        payload: {
          kind: "annotation-marker",
          feature: {
            type: "Feature",
            properties: { _tool: "marker", color: this.annotationColor },
            geometry: {
              type: "Point",
              coordinates: [e.latlng.lng, e.latlng.lat],
            },
          },
        },
      });
    } else if (tool === "text") {
      const text = this.annotationText.trim();
      if (!text) return;
      const label = L.marker(e.latlng, {
        icon: L.divIcon({
          className: "annotation-text",
          html: `<div style="background:white;padding:2px 6px;border:1px solid ${this.annotationColor};color:${this.annotationColor};font-size:11px;font-weight:600;border-radius:3px;white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,0.2)">${escapeHtml(text)}</div>`,
          iconSize: [null as any, 18],
          iconAnchor: [0, 9],
        }),
        interactive: false,
      }).addTo(this.annotationFeatureGroup);
      this.emit({
        type: "layer-click",
        payload: {
          kind: "annotation-text",
          feature: {
            type: "Feature",
            properties: { _tool: "text", _text: text, color: this.annotationColor },
            geometry: {
              type: "Point",
              coordinates: [e.latlng.lng, e.latlng.lat],
            },
          },
        },
      });
    }
  }

  /** Capture annotation features drawn via Leaflet.draw (circle, polyline, polygon). */
  captureAnnotationFromDraw(layer: L.Layer, layerType: string) {
    let feature: GeoJSON.Feature | null = null;
    const tool = this.currentAnnotationTool;

    try {
      if (layerType === "circle") {
        const c = layer as L.Circle;
        const center = c.getLatLng();
        const radius = c.getRadius();
        feature = {
          type: "Feature",
          properties: {
            _tool: "circle",
            _radius_m: Math.round(radius),
            color: this.annotationColor,
          },
          geometry: {
            type: "Point",
            coordinates: [center.lng, center.lat],
          },
        };
      } else if (layerType === "polyline") {
        const p = layer as L.Polyline;
        const latlngs = p.getLatLngs() as L.LatLng[];
        feature = {
          type: "Feature",
          properties: {
            _tool: tool === "freehand" ? "freehand" : "boundary-polyline",
            color: this.annotationColor,
            _vertices: latlngs.length,
          },
          geometry: {
            type: "LineString",
            coordinates: latlngs.map((l) => [l.lng, l.lat]),
          },
        };
      } else if (layerType === "polygon") {
        const p = layer as L.Polygon;
        const latlngs = (p.getLatLngs()[0] as L.LatLng[]) ?? [];
        feature = {
          type: "Feature",
          properties: {
            _tool: "boundary-polygon",
            color: this.annotationColor,
            _vertices: latlngs.length,
          },
          geometry: {
            type: "Polygon",
            coordinates: [
              [...latlngs.map((l) => [l.lng, l.lat]), [latlngs[0]?.lng, latlngs[0]?.lat]],
            ],
          },
        };
      }
    } catch {
      // skip
    }

    if (feature) {
      this.emit({ type: "layer-click", payload: { kind: "annotation", feature } });
    }
  }

  clearAnnotations() {
    this.annotationFeatureGroup.clearLayers();
  }

  getAnnotationFeatureGroup() {
    return this.annotationFeatureGroup;
  }

  // ============================================================
  // Image processing (tile filter)
  // ============================================================

  setImageFilter(config: ImageFilterConfig) {
    this.imageFilterConfig = config;
    this.applyImageFilterToTiles();
  }

  /**
   * Apply image filter to all visible tiles.
   * Iterates through the tile pane and processes each tile's canvas/pixel data.
   * Note: works only if tiles are rendered on canvas (preferCanvas: true).
   */
  private applyImageFilterToTiles() {
    if (!this.imageFilterConfig.enabled || this.imageFilterConfig.filter === "none") {
      // restore original — we can't easily undo, so we just reload tiles
      this.baseLayerInstance.setOpacity(1);
      // remove filter from container
      const tilePane = this.map.getPane("tilePane");
      if (tilePane) {
        tilePane.style.filter = "";
      }
      return;
    }

    // Use CSS filters as a fast, GPU-accelerated alternative
    // (canvas pixel manipulation is slow for large maps)
    const tilePane = this.map.getPane("tilePane");
    if (!tilePane) return;

    const filter = this.imageFilterConfig.filter;
    const k = this.imageFilterConfig.intensity;

    let cssFilter = "";
    switch (filter) {
      case "grayscale":
        cssFilter = `grayscale(${k})`;
        break;
      case "contrast":
        cssFilter = `contrast(${1 + k * 1.5})`;
        break;
      case "invert":
        cssFilter = `invert(${k})`;
        break;
      case "ndvi":
        // pseudo-NDVI via hue-rotate + saturate (approximation only)
        cssFilter = `saturate(${2 + k * 2}) hue-rotate(${90 * k}deg) contrast(${1 + k * 0.3})`;
        break;
      case "ndwi":
        cssFilter = `saturate(${1 + k * 3}) hue-rotate(${200 * k}deg) brightness(${1 - k * 0.1})`;
        break;
      case "thermal":
        cssFilter = `saturate(${3 + k * 4}) hue-rotate(${280 * k}deg) contrast(${1 + k * 0.5}) invert(${k * 0.3})`;
        break;
    }
    tilePane.style.filter = cssFilter;
  }

  /**
   * Capture the current map view as a canvas with image processing applied.
   * Used for the "snapshot" export feature.
   */
  async captureSnapshot(): Promise<string | null> {
    try {
      // Use leaflet-image or html2canvas-style approach
      // For simplicity, we capture the tile pane DOM via SVG foreignObject
      const container = this.map.getContainer();
      const rect = container.getBoundingClientRect();
      const canvas = document.createElement("canvas");
      canvas.width = rect.width;
      canvas.height = rect.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      // Fill with white background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw tiles (simplified — does not handle projection perfectly)
      const tilePane = this.map.getPane("tilePane");
      if (tilePane) {
        const tiles = tilePane.querySelectorAll("img");
        const tileRect = tilePane.getBoundingClientRect();
        for (const tile of Array.from(tiles)) {
          const img = tile as HTMLImageElement;
          if (!img.complete || !img.naturalWidth) continue;
          const tr = img.getBoundingClientRect();
          const x = tr.left - rect.left;
          const y = tr.top - rect.top;
          try {
            ctx.drawImage(img, x, y, tr.width, tr.height);
          } catch {
            // CORS-tainted tiles may throw — skip
          }
        }
      }

      // Apply image filter to the canvas
      if (
        this.imageFilterConfig.enabled &&
        this.imageFilterConfig.filter !== "none"
      ) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const filtered = applyFilter(
          imgData,
          this.imageFilterConfig.filter,
          this.imageFilterConfig.intensity
        );
        ctx.putImageData(filtered, 0, 0);
      }

      return canvas.toDataURL("image/png");
    } catch (err) {
      // Les fonds de carte qui n'autorisent pas la lecture cross-origin
      // (OpenStreetMap standard, OpenTopoMap) "teintent" le canvas : la
      // capture pixel par pixel devient impossible pour ces sources,
      // contrairement au fond Satellite (Esri) qui l'autorise.
      const isSecurityError =
        err instanceof DOMException && err.name === "SecurityError";
      console.error("Snapshot capture failed:", err);
      if (isSecurityError) {
        throw new Error(
          "Ce fond de carte ne permet pas la capture d'image (restriction de sécurité du navigateur). " +
          "Passez sur le fond « Satellite », ou utilisez plutôt le panneau Impression (Imprimer / Exporter en PDF), qui fonctionne avec tous les fonds de carte."
        );
      }
      return null;
    }
  }

  destroy() {
    this.disableAnnotationTool();
    try {
      if (this.miniMap) {
        this.map.removeControl(this.miniMap);
        this.miniMap = null;
      }
    } catch {
      /* ignore */
    }
    this.map.off(L.Draw.Event.CREATED, this.handleDrawCreated);
    this.map.off(L.Draw.Event.EDITED, this.handleDrawEdited);
    this.map.off(L.Draw.Event.DELETED, this.handleDrawDeleted);
    this.map.off("mousemove", this.handleMouseMove);
    this.map.off("zoomend", this.handleZoomChange);
    this.map.off("contextmenu", this.handleReverseGeocode);
    this.map.remove();
  }
}

// Distinct draw colors so handleDrawCreated can tell zone vs. measure layers apart.
const ZONE_DRAW_COLOR = "#27ae60";
const MEASURE_POLYGON_COLOR = "#8e44ad";
const MEASURE_POLYLINE_COLOR = "#2980b9";

/** Escape HTML special characters in user-supplied text. */
function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
