"use client";

import { type RefObject, useState, useCallback } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCartoStore } from "@/lib/store/carto-store";
import { exportProjectToQgis } from "@/lib/carto/qgis-export";
import { downloadBlob, safeFilename } from "@/lib/carto/download";
import {
  geojsonToKml,
} from "@/lib/carto/kml";
import { geojsonToGpx } from "@/lib/carto/gpx";
import { geojsonToCsv } from "@/lib/carto/csv";
import {
  type ExportFormat,
  type CartoLayer,
} from "@/lib/carto/types";
import {
  Share2,
  FileCode,
  FileText,
  Package,
  ExternalLink,
  ImageDown,
  Loader2,
} from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function ExportIntegrationPanel({ managerRef }: Props) {
  const layers = useCartoStore((s) => s.layers);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);

  const [projectTitle, setProjectTitle] = useState("Projet Cartothèque Kankyo");
  const [pngScale, setPngScale] = useState<1 | 2>(2);
  const [pngBusy, setPngBusy] = useState(false);

  function handleQgisExport() {
    if (layers.length === 0) {
      pushToast("warning", "Aucune couche à exporter. Chargez d'abord des données.");
      return;
    }
    exportProjectToQgis(layers, projectTitle || "Projet Cartothèque Kankyo");
    pushToast(
      "success",
      `Export QGIS : script Python + ${layers.length} fichiers GeoJSON téléchargés.`
    );
    setStatus("Export QGIS généré. Placez les fichiers dans le même dossier puis ouvrez le script dans QGIS Python Console.");
  }

  function handleExportAllLayers(format: ExportFormat) {
    if (layers.length === 0) {
      pushToast("warning", "Aucune couche à exporter.");
      return;
    }
    for (const layer of layers) {
      const base = safeFilename(layer.name);
      switch (format) {
        case "geojson":
          downloadBlob(
            JSON.stringify(layer.geojson, null, 2),
            `${base}.geojson`,
            "application/geo+json"
          );
          break;
        case "kml":
          downloadBlob(
            geojsonToKml(layer.geojson),
            `${base}.kml`,
            "application/vnd.google-earth.kml+xml"
          );
          break;
        case "gpx":
          downloadBlob(
            geojsonToGpx(layer.geojson),
            `${base}.gpx`,
            "application/gpx+xml"
          );
          break;
        case "csv":
          downloadBlob(
            geojsonToCsv(layer.geojson),
            `${base}.csv`,
            "text/csv;charset=utf-8"
          );
          break;
      }
    }
    pushToast("success", `${layers.length} couches exportées en ${format.toUpperCase()}.`);
  }

  function handleOpenExternal(url: string, name: string) {
    window.open(url, "_blank");
    pushToast("info", `Ouverture de ${name} dans un nouvel onglet.`);
  }

  const handlePngExport = useCallback(async () => {
    if (pngBusy) return;
    setPngBusy(true);
    try {
      const container = managerRef.current?.getContainer?.() as HTMLElement | undefined;
      // Fallback: look up the leaflet container directly
      const target =
        container ??
        document.querySelector<HTMLElement>(".leaflet-container") ??
        null;
      if (!target) {
        pushToast("error", "Carte introuvable pour la capture PNG.");
        return;
      }
      // Ensure the map is fully rendered at current size before snapshot
      managerRef.current?.invalidateSize?.();
      // Small delay so tiles have time to settle
      await new Promise((r) => setTimeout(r, 200));

      const html2canvas = (await import("html2canvas-pro")).default;
      const canvas = await html2canvas(target, {
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        scale: pngScale,
        logging: false,
        // Capture only the leaflet container, not the surrounding overlays
        width: target.clientWidth,
        height: target.clientHeight,
        windowWidth: target.clientWidth,
        windowHeight: target.clientHeight,
      });
      const blob: Blob | null = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) {
        pushToast("error", "Échec de la génération du PNG.");
        return;
      }
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      downloadBlob(blob, `carte-kankyo-${stamp}.png`, "image/png");
      pushToast(
        "success",
        `PNG ${pngScale}× capturé (${canvas.width}×${canvas.height}px).`
      );
      setStatus(`PNG exporté en ${pngScale}× résolution.`);
    } catch (err) {
      console.error("PNG export failed:", err);
      pushToast("error", "Export PNG échoué (voir console).");
    } finally {
      setPngBusy(false);
    }
  }, [pngBusy, pngScale, pushToast, setStatus, managerRef]);

  return (
    <Panel
      title="Export & Intégration SIG"
      description="Exportez vos données vers QGIS, GRASS, ou d'autres outils SIG professionnels."
      icon={<Share2 className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-3">
        {/* PNG capture */}
        <div className="rounded-md border border-sky-600/30 bg-sky-50/50 p-2.5 dark:bg-sky-950/20">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-sky-700 text-white">
              <ImageDown className="h-3.5 w-3.5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                Capture PNG haute résolution
              </p>
              <p className="text-[10px] text-muted-foreground">
                Instantané de la carte actuelle (html2canvas)
              </p>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Label htmlFor="png-scale" className="text-[10px] text-muted-foreground shrink-0">
              Résolution
            </Label>
            <Select
              value={String(pngScale)}
              onValueChange={(v) => setPngScale(Number(v) as 1 | 2)}
            >
              <SelectTrigger id="png-scale" className="h-8 text-xs w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1" className="text-xs">Normale (1×)</SelectItem>
                <SelectItem value="2" className="text-xs">Haute (2×)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            size="sm"
            className="mt-2 w-full gap-1.5 text-xs"
            onClick={handlePngExport}
            disabled={pngBusy}
          >
            {pngBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImageDown className="h-3.5 w-3.5" />
            )}
            {pngBusy ? "Capture en cours…" : `Capturer PNG (${pngScale}×)`}
          </Button>
          <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
            📸 La capture inclut les couches visibles, annotations et mesures. Les tuiles OSM doivent être chargées (CORS). Pour un rendu vectoriel propre, préférez l'export PDF de mise en page.
          </p>
        </div>

        {/* QGIS Export */}
        <div className="rounded-md border border-emerald-600/30 bg-emerald-50/50 p-2.5 dark:bg-emerald-950/20">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-emerald-700 text-white">
              <FileCode className="h-3.5 w-3.5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                Export vers QGIS
              </p>
              <p className="text-[10px] text-muted-foreground">
                Script Python + GeoJSON · {layers.length} couche(s)
              </p>
            </div>
          </div>
          <div className="mt-2">
            <Label htmlFor="qgis-title" className="text-[10px] text-muted-foreground">
              Titre du projet QGIS
            </Label>
            <Input
              id="qgis-title"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="mt-0.5 h-8 text-xs"
            />
          </div>
          <Button
            size="sm"
            className="mt-2 w-full gap-1.5 text-xs"
            disabled={layers.length === 0}
            onClick={handleQgisExport}
          >
            <Package className="h-3.5 w-3.5" />
            Générer le script QGIS ({layers.length} fichier{layers.length > 1 ? "s" : ""})
          </Button>
          <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
            📦 Le script Python + les fichiers GeoJSON sont téléchargés. Placez-les dans le même dossier, puis ouvrez QGIS → Console Python → Charger le script.
          </p>
        </div>

        {/* Bulk export all layers */}
        <div>
          <p className="text-[11px] font-medium text-muted-foreground mb-1">
            Exporter toutes les couches ({layers.length})
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={layers.length === 0}
              onClick={() => handleExportAllLayers("geojson")}
            >
              <FileText className="h-3.5 w-3.5" />
              Tous en GeoJSON
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={layers.length === 0}
              onClick={() => handleExportAllLayers("kml")}
            >
              <FileText className="h-3.5 w-3.5" />
              Tous en KML
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={layers.length === 0}
              onClick={() => handleExportAllLayers("csv")}
            >
              <FileText className="h-3.5 w-3.5" />
              Tous en CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={layers.length === 0}
              onClick={() => handleExportAllLayers("gpx")}
            >
              <FileText className="h-3.5 w-3.5" />
              Tous en GPX
            </Button>
          </div>
        </div>

        {/* External SIG tools */}
        <div>
          <p className="text-[11px] font-medium text-muted-foreground mb-1">
            Logiciels SIG externes recommandés
          </p>
          <div className="flex flex-col gap-1">
            <button
              onClick={() => handleOpenExternal("https://qgis.org/fr/site/", "QGIS")}
              className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-left hover:bg-muted/50 transition-colors"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded bg-green-700 text-white text-[10px] font-bold">
                QG
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium">QGIS</p>
                <p className="text-[10px] text-muted-foreground">SIG open source gratuit · Recommandé</p>
              </div>
              <ExternalLink className="h-3 w-3 text-muted-foreground" />
            </button>
            <button
              onClick={() => handleOpenExternal("https://grass.osgeo.org/", "GRASS GIS")}
              className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-left hover:bg-muted/50 transition-colors"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded bg-yellow-700 text-white text-[10px] font-bold">
                GR
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium">GRASS GIS</p>
                <p className="text-[10px] text-muted-foreground">Analyse raster & SIG avancé</p>
              </div>
              <ExternalLink className="h-3 w-3 text-muted-foreground" />
            </button>
            <button
              onClick={() => handleOpenExternal("https://www.arcgis.com/", "ArcGIS Online")}
              className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-left hover:bg-muted/50 transition-colors"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded bg-blue-700 text-white text-[10px] font-bold">
                AG
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium">ArcGIS Online</p>
                <p className="text-[10px] text-muted-foreground">SIG cloud ESRI (payant)</p>
              </div>
              <ExternalLink className="h-3 w-3 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Note */}
        <div className="rounded-md bg-amber-50 p-2 dark:bg-amber-950/40">
          <p className="text-[10px] leading-snug text-amber-700 dark:text-amber-300">
            ⚡ Les traitements complexes (MNT, hydrologie avancée, classification raster, calculs de tampons multi-couches) doivent être effectués dans QGIS. Cette application prépare les données et génère un script d'import automatique.
          </p>
        </div>
      </div>
    </Panel>
  );
}
