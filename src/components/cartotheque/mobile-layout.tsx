"use client";

import { useEffect, type RefObject } from "react";
import { useCartoStore } from "@/lib/store/carto-store";
import { Sidebar } from "./sidebar/sidebar";
import { Search, Layers, Wrench, Database, Printer, X, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  managerRef: RefObject<any>;
  children: React.ReactNode;
}

const MOBILE_TABS = [
  { id: "search" as const, label: "Recherche", icon: Search },
  { id: "layers" as const, label: "Couches", icon: Layers },
  { id: "tools" as const, label: "Outils", icon: Wrench },
  { id: "data" as const, label: "Données", icon: Database },
  { id: "print" as const, label: "Rapport", icon: Printer },
];

export function MobileLayout({ managerRef, children }: Props) {
  const isMobile = useCartoStore((s) => s.isMobile);
  const mobilePanel = useCartoStore((s) => s.mobilePanel);
  const setMobilePanel = useCartoStore((s) => s.setMobilePanel);

  // Detect mobile on mount and resize
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      useCartoStore.getState().setIsMobile(mobile);
      if (mobile && !useCartoStore.getState().mobilePanel) {
        // Don't open panel by default on mobile
      }
      if (!mobile) {
        useCartoStore.getState().setMobilePanel(null);
      }
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  if (!isMobile) {
    return <>{children}</>;
  }

  return (
    <>
      {children}
      {/* Mobile bottom sheet panel */}
      {mobilePanel && (
        <div className="fixed inset-0 z-[3000] md:hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setMobilePanel(null)}
          />
          {/* Bottom sheet */}
          <div className="absolute bottom-0 left-0 right-0 max-h-[80vh] rounded-t-2xl bg-background shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b px-4 py-3 shrink-0">
              <h2 className="text-sm font-semibold">
                {MOBILE_TABS.find((t) => t.id === mobilePanel)?.label}
              </h2>
              <button
                onClick={() => setMobilePanel(null)}
                className="rounded-full p-1 hover:bg-muted"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto carto-scroll p-3" style={{ maxHeight: "70vh" }}>
              <MobilePanelContent panel={mobilePanel} managerRef={managerRef} />
            </div>
          </div>
        </div>
      )}
      {/* Bottom navigation bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-[2500] border-t bg-background/95 backdrop-blur md:hidden">
        <div className="flex items-center justify-around px-1 py-1 safe-area-inset-bottom">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = mobilePanel === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setMobilePanel(active ? null : tab.id)}
                className={cn(
                  "flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 px-1 transition-colors",
                  active ? "text-emerald-600" : "text-muted-foreground"
                )}
                aria-label={tab.label}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[9px] font-medium">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function MobilePanelContent({
  panel,
  managerRef,
}: {
  panel: "search" | "layers" | "tools" | "data" | "print";
  managerRef: RefObject<any>;
}) {
  // We render the Sidebar but filter to show only relevant panels
  return (
    <div className="space-y-3">
      {/* For mobile, we show a simplified version */}
      {panel === "search" && (
        <div className="space-y-3">
          <MobileHint icon="🔍" text="Recherchez un lieu, naviguez, ou utilisez les favoris." />
          <Sidebar managerRef={managerRef} mobileFilter={["search", "navigation", "base-layer"]} />
        </div>
      )}
      {panel === "layers" && (
        <div className="space-y-3">
          <MobileHint icon="🗺️" text="Gérez vos couches : visibilité, couleur, transparence." />
          <Sidebar managerRef={managerRef} mobileFilter={["layers", "zone"]} />
        </div>
      )}
      {panel === "tools" && (
        <div className="space-y-3">
          <MobileHint icon="📐" text="Outils de dessin, mesures, annotations et analyses." />
          <Sidebar managerRef={managerRef} mobileFilter={["measure", "annotations", "hydrology", "image", "analysis", "dem"]} />
        </div>
      )}
      {panel === "data" && (
        <div className="space-y-3">
          <MobileHint icon="💾" text="Téléchargez et importez des données par pays." />
          <Sidebar managerRef={managerRef} mobileFilter={["overpass", "data-library", "import"]} />
        </div>
      )}
      {panel === "print" && (
        <div className="space-y-3">
          <MobileHint icon="🖨️" text="Mettez en page votre carte pour le rapport." />
          <Sidebar managerRef={managerRef} mobileFilter={["print", "export"]} />
        </div>
      )}
    </div>
  );
}

function MobileHint({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2">
      <p className="text-xs text-emerald-700 dark:text-emerald-300">
        <span className="mr-1">{icon}</span>
        {text}
      </p>
    </div>
  );
}
