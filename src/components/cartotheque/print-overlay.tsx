"use client";

import { useEffect, type RefObject } from "react";
import { useCartoStore } from "@/lib/store/carto-store";
import { Button } from "@/components/ui/button";
import { Printer, X, Info } from "lucide-react";
import { formatArea } from "@/lib/carto/geojson-utils";

interface Props {
  managerRef: RefObject<any>;
}

const FORMAT_PAGE_RULE: Record<string, string> = {
  "a4-landscape": "A4 landscape",
  "a4-portrait": "A4 portrait",
  "a3-landscape": "A3 landscape",
  "a3-portrait": "A3 portrait",
};

const FORMAT_LABEL: Record<string, string> = {
  "a4-landscape": "A4 paysage",
  "a4-portrait": "A4 portrait",
  "a3-landscape": "A3 paysage",
  "a3-portrait": "A3 portrait",
};

export function PrintOverlay({ managerRef }: Props) {
  const printMode = useCartoStore((s) => s.printMode);
  const setPrintMode = useCartoStore((s) => s.setPrintMode);
  const printConfig = useCartoStore((s) => s.printConfig);
  const layers = useCartoStore((s) => s.layers);
  const zone = useCartoStore((s) => s.zone);
  const pushToast = useCartoStore((s) => s.pushToast);

  // Toggle body class
  useEffect(() => {
    if (printMode) {
      document.body.classList.add("print-mode");
    } else {
      document.body.classList.remove("print-mode");
    }
    return () => document.body.classList.remove("print-mode");
  }, [printMode]);

  // Invalidate map when entering print mode
  useEffect(() => {
    if (printMode) {
      const t1 = setTimeout(() => managerRef.current?.invalidateSize(), 100);
      const t2 = setTimeout(() => managerRef.current?.invalidateSize(), 400);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [printMode, managerRef]);

  // Set the @page rule dynamically based on selected format
  useEffect(() => {
    if (!printMode) return;
    const rule = FORMAT_PAGE_RULE[printConfig.format] || "A4 landscape";
    let styleEl = document.getElementById(
      "carto-print-page-rule"
    ) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "carto-print-page-rule";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${rule}; margin: 0; } }`;
    return () => {
      styleEl?.remove();
    };
  }, [printMode, printConfig.format]);

  if (!printMode) return null;

  const visibleLayers = layers.filter((l) => l.visible);

  function handlePrint() {
    managerRef.current?.invalidateSize();
    setTimeout(() => window.print(), 250);
  }

  function handleExit() {
    setPrintMode(false);
    setTimeout(() => managerRef.current?.invalidateSize(), 250);
  }

  return (
    <>
      {/* Action bar (screen only, hidden during print) */}
      <div className="carto-print-actionbar fixed left-0 right-0 top-0 z-[2600] flex items-center justify-between border-b bg-background/95 px-4 py-2 shadow-sm backdrop-blur print:hidden">
        <div className="flex items-center gap-3">
          <Printer className="h-4 w-4 text-emerald-700" />
          <div>
            <p className="text-sm font-semibold">
              Mise en page — {FORMAT_LABEL[printConfig.format]}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Ajustez le cadrage de la carte, puis cliquez sur « Imprimer / PDF ».
              Dans la boîte d'impression, choisissez « Enregistrer au format PDF ».
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExit} className="gap-1.5">
            <X className="h-3.5 w-3.5" />
            Fermer l'aperçu
          </Button>
          <Button size="sm" onClick={handlePrint} className="gap-1.5">
            <Printer className="h-3.5 w-3.5" />
            Imprimer / Exporter en PDF
          </Button>
        </div>
      </div>

      {/* Header band (visible on print only) */}
      {(printConfig.title || printConfig.subtitle) && (
        <div className="carto-print-header fixed left-0 right-0 top-0 z-[2400] hidden border-b border-emerald-700/40 bg-white px-8 py-3 print:block">
          {printConfig.title && (
            <h1 className="text-xl font-bold leading-tight text-emerald-900">
              {printConfig.title}
            </h1>
          )}
          {printConfig.subtitle && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {printConfig.subtitle}
            </p>
          )}
        </div>
      )}

      {/* On-screen header (visible during interactive preview, hidden on print) */}
      {(printConfig.title || printConfig.subtitle) && (
        <div className="carto-print-header-screen fixed left-0 right-0 top-[52px] z-[2400] border-b border-emerald-700/40 bg-white/95 px-8 py-3 backdrop-blur print:hidden">
          {printConfig.title && (
            <h1 className="text-xl font-bold leading-tight text-emerald-900">
              {printConfig.title}
            </h1>
          )}
          {printConfig.subtitle && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {printConfig.subtitle}
            </p>
          )}
        </div>
      )}

      {/* North arrow */}
      {printConfig.northArrow && (
        <div
          className="fixed right-4 z-[2400]"
          style={{ top: printConfig.title || printConfig.subtitle ? "120px" : "60px" }}
        >
          <NorthArrow />
        </div>
      )}

      {/* Zone overlay indicator */}
      {zone.bbox && (
        <div
          className="fixed left-4 z-[2400] rounded-md bg-emerald-700/90 px-2 py-1 text-[11px] font-medium text-white shadow print:bg-emerald-700"
          style={{ top: printConfig.title || printConfig.subtitle ? "120px" : "60px" }}
        >
          Zone d'étude : {zone.type === "polygon" ? "polygone" : "rectangle"}
          {zone.areaM2 != null && ` · ${formatArea(zone.areaM2)}`}
        </div>
      )}

      {/* Legend / footer */}
      <div className="carto-print-footer fixed bottom-0 left-0 right-0 z-[2400] border-t border-emerald-700/40 bg-white/95 px-8 py-2 backdrop-blur print:bg-white">
        <div className="flex items-end justify-between gap-4">
          {printConfig.legend ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {visibleLayers.map((l) => (
                <div key={l.id} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm"
                    style={{ background: l.color }}
                  />
                  <span className="text-[11px] font-medium text-foreground">
                    {l.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    ({l.featureCount})
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div />
          )}
          <div className="text-right text-[10px] leading-tight text-muted-foreground">
            {printConfig.author && <p className="font-medium">{printConfig.author}</p>}
            {printConfig.source && <p>Source : {printConfig.source}</p>}
            <p>
              {new Date().toLocaleDateString("fr-FR", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>
        </div>
      </div>

      {/* Helper hint (screen only) */}
      <div className="carto-print-hint fixed bottom-12 left-1/2 z-[2500] -translate-x-1/2 rounded-full bg-background/90 px-3 py-1.5 text-[11px] text-muted-foreground shadow ring-1 ring-border print:hidden">
        <Info className="mr-1 inline h-3 w-3" />
        Ajustez le zoom et le centrage — la carte s'imprime telle qu'affichée.
      </div>
    </>
  );
}

function NorthArrow() {
  return (
    <svg
      width="40"
      height="54"
      viewBox="0 0 46 60"
      xmlns="http://www.w3.org/2000/svg"
    >
      <polygon
        points="23,2 34,40 23,32 12,40"
        fill="#065f46"
        stroke="#064e3b"
      />
      <text
        x="23"
        y="56"
        textAnchor="middle"
        fontSize="16"
        fontWeight="bold"
        fill="#065f46"
      >
        N
      </text>
    </svg>
  );
}
