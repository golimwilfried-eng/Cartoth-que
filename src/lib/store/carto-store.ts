// ============================================================
// Cartothèque store — global state managed with Zustand.
// UI state lives here; the Leaflet map is the imperative sink
// that subscribes to changes via the manager hook.
// ============================================================

"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  type BaseLayerKey,
  type CartoLayer,
  type ExportFormat,
  type PrintConfig,
  type ThematicLayerKey,
  type ZoneInfo,
  type AnnotationTool,
  type ImageFilter,
  type ImageFilterConfig,
  DEFAULT_PRINT_CONFIG,
  PALETTE,
} from "@/lib/carto/types";

export type ToastKind = "info" | "success" | "warning" | "error";
export interface Toast {
  id: string;
  kind: ToastKind;
  message: string;
}

export type DrawTool =
  | "none"
  | "zone-rectangle"
  | "zone-polygon"
  | "measure";

/** Currently active annotation tool (separate from the zone/measure tools). */
export type ActiveAnnotationTool = AnnotationTool;

export interface AnalysisResult {
  id: string;
  kind: "buffer" | "intersect" | "difference" | "dissolve" | "convex-hull" | "voronoi" | "tessellate" | "centroid" | "bbox" | "stats";
  inputLayerIds: string[];
  outputLayerId?: string;
  summary: string;
  createdAt: number;
}

export interface Bookmark {
  id: string;
  name: string;
  lat: number;
  lng: number;
  zoom: number;
  createdAt: number;
}

export interface CartoState {
  // --- base map ---
  baseLayer: BaseLayerKey;

  // --- drawing ---
  drawTool: DrawTool;
  zone: ZoneInfo;
  filterByPolygon: boolean;
  measureCount: number;

  // --- annotations (freehand drawing) ---
  annotationTool: ActiveAnnotationTool;
  annotationColor: string;
  annotationText: string;
  annotations: GeoJSON.FeatureCollection;
  annotationLayerId: string | null;

  // --- layers ---
  layers: CartoLayer[];
  selectedLayerId: string | null;
  exportFormat: ExportFormat;

  // --- thematic (Overpass) ---
  selectedThematic: ThematicLayerKey;
  isLoadingOverpass: boolean;

  // --- image processing ---
  imageFilter: ImageFilterConfig;

  // --- analysis history ---
  analysisHistory: AnalysisResult[];

  // --- bookmarks (saved map positions) ---
  bookmarks: Bookmark[];

  // --- layer transparency (per-layer override, 0..1) ---
  layerOpacity: Record<string, number>;

  // --- print ---
  printConfig: PrintConfig;
  printMode: boolean;

  // --- ui ---
  status: string;
  cursorCoords: string;
  currentZoom: number;
  toasts: Toast[];
  sidebarOpen: boolean;

  // --- simple mode (beginner) + mobile ---
  simpleMode: boolean;
  isMobile: boolean;
  mobilePanel: "search" | "layers" | "tools" | "data" | "print" | null;
  onboardingCompleted: boolean;
}

export interface CartoActions {
  setBaseLayer: (key: BaseLayerKey) => void;
  setDrawTool: (tool: DrawTool) => void;
  setZone: (zone: ZoneInfo) => void;
  setFilterByPolygon: (v: boolean) => void;
  bumpMeasureCount: () => void;
  clearMeasures: () => void;

  addLayer: (l: Omit<CartoLayer, "id" | "color">) => string;
  removeLayer: (id: string) => void;
  toggleLayerVisibility: (id: string) => void;
  setLayerColor: (id: string, color: string) => void;
  selectLayer: (id: string | null) => void;
  setExportFormat: (f: ExportFormat) => void;
  clearAllLayers: () => void;

  setSelectedThematic: (t: ThematicLayerKey) => void;
  setLoadingOverpass: (v: boolean) => void;

  // annotations
  setAnnotationTool: (t: ActiveAnnotationTool) => void;
  setAnnotationColor: (c: string) => void;
  setAnnotationText: (s: string) => void;
  addAnnotation: (f: GeoJSON.Feature) => void;
  clearAnnotations: () => void;

  // image processing
  setImageFilter: (patch: Partial<ImageFilterConfig>) => void;

  // analysis history
  addAnalysisResult: (r: AnalysisResult) => void;
  clearAnalysisHistory: () => void;

  // bookmarks
  addBookmark: (b: Omit<Bookmark, "id" | "createdAt">) => void;
  removeBookmark: (id: string) => void;

  // layer opacity
  setLayerOpacity: (id: string, opacity: number) => void;

  setPrintConfig: (patch: Partial<PrintConfig>) => void;
  setPrintMode: (v: boolean) => void;

  setStatus: (msg: string) => void;
  setCursorCoords: (s: string) => void;
  setCurrentZoom: (z: number) => void;
  pushToast: (kind: ToastKind, message: string) => void;
  dismissToast: (id: string) => void;
  toggleSidebar: () => void;

  // --- simple mode (beginner) + mobile ---
  setSimpleMode: (v: boolean) => void;
  setIsMobile: (v: boolean) => void;
  setMobilePanel: (p: "search" | "layers" | "tools" | "data" | "print" | null) => void;
  setOnboardingCompleted: (v: boolean) => void;
}

export type CartoStore = CartoState & CartoActions;

const initial: CartoState = {
  baseLayer: "osm",
  drawTool: "none",
  zone: { bbox: null, type: null, ring: null, areaM2: null },
  filterByPolygon: false,
  measureCount: 0,
  annotationTool: "none",
  annotationColor: "#c0392b",
  annotationText: "",
  annotations: { type: "FeatureCollection", features: [] },
  annotationLayerId: null,
  layers: [],
  selectedLayerId: null,
  exportFormat: "geojson",
  selectedThematic: "hydrologie",
  isLoadingOverpass: false,
  imageFilter: { filter: "none", intensity: 0.8, enabled: false },
  analysisHistory: [],
  bookmarks: [],
  layerOpacity: {},
  printConfig: { ...DEFAULT_PRINT_CONFIG },
  printMode: false,
  status: "Dessinez une zone d'étude pour commencer.",
  cursorCoords: "Lat -- | Lon --",
  currentZoom: 7,
  toasts: [],
  sidebarOpen: true,
  simpleMode: false,
  isMobile: false,
  mobilePanel: null,
  onboardingCompleted: false,
};

let layerCounter = 0;
function nextLayerId(): string {
  layerCounter += 1;
  return `c${layerCounter}`;
}

function pickColor(layerCount: number): string {
  return PALETTE[layerCount % PALETTE.length];
}

export const useCartoStore = create<CartoStore>()(
  persist(
    (set, get) => ({
  ...initial,

  setBaseLayer: (key) => set({ baseLayer: key }),

  setDrawTool: (tool) => set({ drawTool: tool }),
  setZone: (zone) => set({ zone }),
  setFilterByPolygon: (v) => set({ filterByPolygon: v }),
  bumpMeasureCount: () =>
    set((s) => ({ measureCount: s.measureCount + 1 })),
  clearMeasures: () => set({ measureCount: 0 }),

  addLayer: (l) => {
    const id = nextLayerId();
    const color = pickColor(get().layers.length);
    const layer: CartoLayer = { ...l, id, color };
    set((s) => ({ layers: [...s.layers, layer] }));
    return id;
  },
  removeLayer: (id) =>
    set((s) => ({
      layers: s.layers.filter((l) => l.id !== id),
      selectedLayerId:
        s.selectedLayerId === id ? null : s.selectedLayerId,
    })),
  toggleLayerVisibility: (id) =>
    set((s) => ({
      layers: s.layers.map((l) =>
        l.id === id ? { ...l, visible: !l.visible } : l
      ),
    })),
  setLayerColor: (id, color) =>
    set((s) => ({
      layers: s.layers.map((l) =>
        l.id === id ? { ...l, color } : l
      ),
    })),
  selectLayer: (id) => set({ selectedLayerId: id }),
  setExportFormat: (f) => set({ exportFormat: f }),
  clearAllLayers: () => set({ layers: [], selectedLayerId: null }),

  setSelectedThematic: (t) => set({ selectedThematic: t }),
  setLoadingOverpass: (v) => set({ isLoadingOverpass: v }),

  // annotations
  setAnnotationTool: (t) => set({ annotationTool: t }),
  setAnnotationColor: (c) => set({ annotationColor: c }),
  setAnnotationText: (s) => set({ annotationText: s }),
  addAnnotation: (f) =>
    set((s) => ({
      annotations: {
        type: "FeatureCollection",
        features: [...s.annotations.features, f],
      },
    })),
  clearAnnotations: () =>
    set({
      annotations: { type: "FeatureCollection", features: [] },
    }),

  // image processing
  setImageFilter: (patch) =>
    set((s) => ({ imageFilter: { ...s.imageFilter, ...patch } })),

  // analysis history
  addAnalysisResult: (r) =>
    set((s) => ({ analysisHistory: [r, ...s.analysisHistory].slice(0, 20) })),
  clearAnalysisHistory: () => set({ analysisHistory: [] }),

  // bookmarks
  addBookmark: (b) =>
    set((s) => ({
      bookmarks: [
        { ...b, id: `bm${Date.now()}`, createdAt: Date.now() },
        ...s.bookmarks,
      ],
    })),
  removeBookmark: (id) =>
    set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== id) })),

  // layer opacity
  setLayerOpacity: (id, opacity) =>
    set((s) => ({
      layerOpacity: { ...s.layerOpacity, [id]: opacity },
    })),

  setPrintConfig: (patch) =>
    set((s) => ({ printConfig: { ...s.printConfig, ...patch } })),
  setPrintMode: (v) => set({ printMode: v }),

  setStatus: (msg) => set({ status: msg }),
  setCursorCoords: (str) => set({ cursorCoords: str }),
  setCurrentZoom: (z) => set({ currentZoom: z }),

  pushToast: (kind, message) => {
    const id = `t${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts, { id, kind, message }] }));
    // auto-dismiss after 5s
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 5000);
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

  // simple mode + mobile
  setSimpleMode: (v: boolean) => set({ simpleMode: v }),
  setIsMobile: (v: boolean) => set({ isMobile: v }),
  setMobilePanel: (p: "search" | "layers" | "tools" | "data" | "print" | null) => set({ mobilePanel: p }),
  setOnboardingCompleted: (v: boolean) => set({ onboardingCompleted: v }),
    }),
    {
      name: "cartotheque-kankyo-storage",
      storage: createJSONStorage(() => {
        if (typeof window === "undefined") {
          return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
        }
        return localStorage;
      }),
      partialize: (state) => ({
        bookmarks: state.bookmarks,
        printConfig: state.printConfig,
        exportFormat: state.exportFormat,
        baseLayer: state.baseLayer,
        simpleMode: state.simpleMode,
        onboardingCompleted: state.onboardingCompleted,
      }),
    }
  )
);
