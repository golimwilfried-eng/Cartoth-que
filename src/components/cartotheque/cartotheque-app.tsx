"use client";

import { useEffect, useState } from "react";
import { useCartoManager } from "@/hooks/use-carto-manager";
import { useCartoStore } from "@/lib/store/carto-store";
import { Sidebar } from "./sidebar/sidebar";
import { MapView } from "./map-view";
import { PrintOverlay } from "./print-overlay";
import { ToastStack } from "./toast-stack";
import { MapLoader } from "./map-loader";
import { MobileLayout } from "./mobile-layout";
import { Onboarding } from "./onboarding";
import { ProjectManager } from "./project-manager";
import { Button } from "@/components/ui/button";
import { PanelLeftClose, PanelLeftOpen, Printer, Sparkles, HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function CartothequeApp() {
  const { containerRef, managerRef, ready } = useCartoManager();
  const sidebarOpen = useCartoStore((s) => s.sidebarOpen);
  const toggleSidebar = useCartoStore((s) => s.toggleSidebar);
  const printMode = useCartoStore((s) => s.printMode);
  const layers = useCartoStore((s) => s.layers);
  const setPrintMode = useCartoStore((s) => s.setPrintMode);
  const pushToast = useCartoStore((s) => s.pushToast);
  const simpleMode = useCartoStore((s) => s.simpleMode);
  const setSimpleMode = useCartoStore((s) => s.setSimpleMode);
  const isMobile = useCartoStore((s) => s.isMobile);

  // re-invalidate map size when sidebar toggles
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => managerRef.current?.invalidateSize(), 250);
    return () => clearTimeout(t);
  }, [sidebarOpen, ready]);

  function handleEnterPrintMode() {
    if (layers.filter((l) => l.visible).length === 0) {
      pushToast(
        "warning",
        "Aucune couche visible. Ajoutez / affichez au moins une couche avant la mise en page."
      );
      return;
    }
    setPrintMode(true);
    setTimeout(() => managerRef.current?.invalidateSize(), 250);
  }

  function handleToggleSimpleMode() {
    const next = !simpleMode;
    setSimpleMode(next);
    pushToast(
      "info",
      next
        ? "Mode simple activé — seuls les panneaux essentiels sont visibles."
        : "Mode complet activé — tous les panneaux sont visibles."
    );
  }

  function handleShowOnboarding() {
    useCartoStore.getState().setOnboardingCompleted(false);
  }

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-muted/20">
      {/* Onboarding wizard */}
      <Onboarding />

      {/* Sidebar — hidden on mobile (replaced by bottom nav) */}
      {!isMobile && (
        <div
          className={cn(
            "carto-app-sidebar relative h-full shrink-0 transition-[width] duration-200 ease-out",
            sidebarOpen ? "w-[360px]" : "w-0"
          )}
        >
          {sidebarOpen && (
            <div className="h-full w-[360px] overflow-hidden border-r bg-sidebar">
              <Sidebar managerRef={managerRef} />
            </div>
          )}
        </div>
      )}

      {/* Main map area */}
      <div className="carto-app-map-wrap relative flex h-full flex-1 flex-col">
        {/* Top toolbar */}
        <div className="carto-app-toolbar flex h-12 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur">
          {!isMobile && (
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleSidebar}
              aria-label={sidebarOpen ? "Masquer le panneau" : "Afficher le panneau"}
              title={sidebarOpen ? "Masquer le panneau" : "Afficher le panneau"}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </Button>
          )}
          <div className="flex items-baseline gap-2">
            <h1 className="text-sm font-semibold tracking-tight">
              Cartothèque Kankyo
            </h1>
            <span className="hidden text-xs text-muted-foreground lg:inline">
              Cartes pour rapports d'étude
            </span>
          </div>
          <div className="flex-1" />
          {/* Project manager */}
          <ProjectManager managerRef={managerRef} />
          {/* Simple/Complete mode toggle */}
          <Button
            variant={simpleMode ? "outline" : "ghost"}
            size="sm"
            onClick={handleToggleSimpleMode}
            className="gap-1.5"
            title={simpleMode ? "Passer en mode complet" : "Passer en mode simple"}
          >
            <Sparkles className={cn("h-3.5 w-3.5", simpleMode && "text-emerald-600")} />
            <span className="hidden md:inline">
              {simpleMode ? "Mode simple" : "Mode complet"}
            </span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleShowOnboarding}
            className="gap-1.5"
            title="Aide / Guide"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Aide</span>
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleEnterPrintMode}
            className="gap-1.5"
          >
            <Printer className="h-4 w-4" />
            <span className="hidden sm:inline">Mise en page rapport</span>
            <span className="sm:hidden">Rapport</span>
          </Button>
        </div>

        {/* Map container */}
        <div className="relative flex-1 pb-14 md:pb-0">
          <div ref={containerRef} className="absolute inset-0" />
          {!ready && <MapLoader />}
          <ZoneBadge managerRef={managerRef} />
          <StatusBar managerRef={managerRef} />
        </div>
      </div>

      {/* Print overlay (only visible in print mode) */}
      <PrintOverlay managerRef={managerRef} />

      {/* Mobile layout (bottom nav + sheets) */}
      <MobileLayout managerRef={managerRef}>{null}</MobileLayout>

      {/* Toasts */}
      <ToastStack />
    </div>
  );
}

function StatusBar({ managerRef }: { managerRef: React.RefObject<any> }) {
  const coords = useCartoStore((s) => s.cursorCoords);
  const zoom = useCartoStore((s) => s.currentZoom);
  const baseLayer = useCartoStore((s) => s.baseLayer);
  const layerCount = useCartoStore((s) => s.layers.length);
  const printMode = useCartoStore((s) => s.printMode);

  // Compute approximate scale at current zoom (at equator)
  // Each zoom level halves the scale. At zoom 0, ~156km/px; at zoom 7, ~1.2km/px
  const scaleM = 156543.03392 * Math.cos(0) / Math.pow(2, zoom);
  const scaleText =
    scaleM >= 1000
      ? `${(scaleM / 1000).toFixed(1)} km/px`
      : `${scaleM.toFixed(0)} m/px`;

  if (printMode) return null;

  return (
    <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-[1000] flex items-center justify-between gap-2 print:hidden">
      {/* Left: coordinates + zoom */}
      <div className="flex items-center gap-1.5">
        <div className="rounded-md bg-background/90 px-2.5 py-1 text-[11px] font-mono shadow-sm ring-1 ring-border/60 backdrop-blur">
          {coords}
        </div>
        <div className="rounded-md bg-background/90 px-2 py-1 text-[11px] font-mono shadow-sm ring-1 ring-border/60 backdrop-blur">
          <span className="text-muted-foreground">Zoom</span>{" "}
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{zoom}</span>
        </div>
        <div className="hidden sm:block rounded-md bg-background/90 px-2 py-1 text-[11px] font-mono shadow-sm ring-1 ring-border/60 backdrop-blur">
          <span className="text-muted-foreground">Échelle</span>{" "}
          <span className="font-semibold">{scaleText}</span>
        </div>
      </div>

      {/* Right: CRS + layer count + base layer */}
      <div className="flex items-center gap-1.5">
        <div className="hidden md:block rounded-md bg-background/90 px-2 py-1 text-[11px] font-mono shadow-sm ring-1 ring-border/60 backdrop-blur">
          <span className="text-muted-foreground">CRS</span>{" "}
          <span className="font-semibold">EPSG:4326</span>
        </div>
        <div className="hidden md:block rounded-md bg-background/90 px-2 py-1 text-[11px] shadow-sm ring-1 ring-border/60 backdrop-blur">
          <span className="text-muted-foreground">Fond</span>{" "}
          <span className="font-semibold">
            {baseLayer === "osm" ? "OSM" : baseLayer === "satellite" ? "Satellite" : "Topo"}
          </span>
        </div>
        <div className="rounded-md bg-background/90 px-2 py-1 text-[11px] shadow-sm ring-1 ring-border/60 backdrop-blur">
          <span className="text-muted-foreground">Couches</span>{" "}
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{layerCount}</span>
        </div>
      </div>
    </div>
  );
}

function ZoneBadge({
  managerRef,
}: {
  managerRef: React.RefObject<any>;
}) {
  const zone = useCartoStore((s) => s.zone);
  const setZone = useCartoStore((s) => s.setZone);
  const pushToast = useCartoStore((s) => s.pushToast);
  const printMode = useCartoStore((s) => s.printMode);

  if (!zone.bbox || printMode) return null;

  const fmt =
    zone.areaM2 != null
      ? zone.areaM2 >= 1_000_000
        ? (zone.areaM2 / 1_000_000).toFixed(2) + " km²"
        : zone.areaM2 >= 10_000
        ? (zone.areaM2 / 10_000).toFixed(2) + " ha"
        : Math.round(zone.areaM2) + " m²"
      : "";

  return (
    <div className="pointer-events-auto absolute right-2 top-2 z-[1000] flex items-center gap-2 rounded-md bg-emerald-600/95 px-3 py-1.5 text-xs font-medium text-white shadow-md">
      <span className="h-1.5 w-1.5 rounded-full bg-white" />
      <span>
        Zone {zone.type === "polygon" ? "polygone" : "rectangle"}
        {fmt && <span className="opacity-90"> · {fmt}</span>}
      </span>
      <button
        className="ml-1 rounded px-1.5 py-0.5 hover:bg-white/20"
        onClick={() => {
          managerRef.current?.clearZone();
          setZone({
            bbox: null,
            type: null,
            ring: null,
            areaM2: null,
          });
          pushToast("info", "Zone d'étude effacée.");
        }}
        aria-label="Effacer la zone"
      >
        ✕
      </button>
    </div>
  );
}
