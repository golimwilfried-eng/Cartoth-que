"use client";

import { type RefObject, useEffect, useState } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useCartoStore } from "@/lib/store/carto-store";
import {
  COUNTRY_CATALOG,
  DATASET_CATALOG,
  getGeofabrikUrl,
  type CountryCatalogEntry,
  type DatasetKind,
} from "@/lib/carto/data-catalog";
import { formatBytes } from "@/lib/carto/format";
import {
  Database,
  Download,
  Loader2,
  CheckCircle2,
  Trash2,
  Upload,
  Plus,
  FolderOpen,
  ExternalLink,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { safeFetchJson } from "@/lib/carto/safe-fetch";

interface Props {
  managerRef: RefObject<any>;
}

interface StoredDataset {
  id: string;
  name: string;
  kind: string;
  source: string;
  countryIso3: string;
  featureCount: number;
  sizeBytes: number;
  bbox: string | null;
  downloadedAt: string;
  notes: string | null;
}

interface DownloadProgress {
  countryIso3: string;
  kind: string;
  status: "downloading" | "done" | "error";
  message?: string;
}

export function DataLibraryPanel({ managerRef }: Props) {
  const addLayer = useCartoStore((s) => s.addLayer);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);

  const [selectedCountry, setSelectedCountry] = useState<string>("CIV");
  const [storedDatasets, setStoredDatasets] = useState<StoredDataset[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [downloads, setDownloads] = useState<DownloadProgress[]>([]);
  const [importOpen, setImportOpen] = useState(false);

  // Import form state
  const [importName, setImportName] = useState("");
  const [importKind, setImportKind] = useState<string>("custom");
  const [importCountry, setImportCountry] = useState<string>("GLOBAL");
  const [importFile, setImportFile] = useState<File | null>(null);

  // Search filter for countries
  const [countrySearch, setCountrySearch] = useState("");

  // Bulk download state
  const [bulkDownloading, setBulkDownloading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number; current: string } | null>(null);

  async function refreshDatasets() {
    setLoadingList(true);
    try {
      const result = await safeFetchJson<{ datasets: StoredDataset[] }>(`/api/datasets/list?country=${selectedCountry}`);
      if (result.ok && result.data) {
        setStoredDatasets(result.data.datasets || []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    // Récupération des jeux de données pour le pays sélectionné : schéma
    // standard "fetch au changement de paramètre", gardé par la dépendance
    // [selectedCountry] — pas de risque de rendu en cascade.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshDatasets();
  }, [selectedCountry]);

  // Filtered countries based on search
  const filteredCountries = COUNTRY_CATALOG.filter((c) => {
    if (!countrySearch.trim()) return true;
    const q = countrySearch.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.nameEn.toLowerCase().includes(q) ||
      c.iso3.toLowerCase().includes(q) ||
      c.iso2.toLowerCase().includes(q) ||
      c.region.toLowerCase().includes(q)
    );
  });

  // Group filtered countries by region
  const countriesByRegion = filteredCountries.reduce((acc, c) => {
    if (!acc[c.region]) acc[c.region] = [];
    acc[c.region].push(c);
    return acc;
  }, {} as Record<string, typeof COUNTRY_CATALOG>);

  // Bulk download: download all auto-downloadable datasets for selected country
  async function handleBulkDownload() {
    const autoKinds = DATASET_CATALOG.filter((d) => d.autoDownload);
    setBulkDownloading(true);
    setBulkProgress({ done: 0, total: autoKinds.length, current: "" });
    pushToast("info", `Téléchargement groupé de ${autoKinds.length} datasets pour ${selectedCountry}…`);

    let successCount = 0;
    let errorCount = 0;
    for (let i = 0; i < autoKinds.length; i++) {
      const d = autoKinds[i];
      setBulkProgress({ done: i, total: autoKinds.length, current: d.label });
      try {
        const result = await safeFetchJson("/api/datasets/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ countryIso3: selectedCountry, kind: d.kind }),
        });
        if (result.ok) {
          successCount++;
        } else {
          errorCount++;
        }
      } catch {
        errorCount++;
      }
    }
    setBulkProgress({ done: autoKinds.length, total: autoKinds.length, current: "" });
    setBulkDownloading(false);
    await refreshDatasets();
    if (errorCount === 0) {
      pushToast("success", `✅ ${successCount}/${autoKinds.length} datasets téléchargés avec succès.`);
    } else {
      pushToast("warning", `${successCount} réussis, ${errorCount} échecs. Voir les détails dans la liste.`);
    }
  }

  // Check data freshness (stale if > 180 days old)
  function getDataFreshness(downloadedAt: string): { fresh: boolean; daysOld: number; label: string } {
    const dlDate = new Date(downloadedAt);
    const now = new Date();
    const daysOld = Math.floor((now.getTime() - dlDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysOld < 30) return { fresh: true, daysOld, label: "Récent" };
    if (daysOld < 90) return { fresh: true, daysOld, label: `${daysOld}j` };
    if (daysOld < 180) return { fresh: false, daysOld, label: `${daysOld}j` };
    return { fresh: false, daysOld, label: "Obsolète" };
  }

  async function handleDownload(kind: DatasetKind) {
    const catalog = DATASET_CATALOG.find((d) => d.kind === kind);
    if (!catalog) return;

    if (!catalog.autoDownload) {
      // For large datasets, redirect to Geofabrik (country-specific shapefile)
      const geofabrikUrl = getGeofabrikUrl(selectedCountry);
      const country = COUNTRY_CATALOG.find((c) => c.iso3 === selectedCountry);

      if (geofabrikUrl) {
        pushToast(
          "info",
          `Téléchargement depuis Geofabrik (shapefile complet pour ${country?.name}). Décompressez le .zip puis importez le .shp via « Importer un fichier ».`
        );
        window.open(geofabrikUrl, "_blank");
      } else {
        pushToast("info", `Lien externe : ${catalog.sourceUrl}`);
        window.open(catalog.sourceUrl, "_blank");
      }
      return;
    }

    setDownloads((prev) => [
      ...prev,
      {
        countryIso3: selectedCountry,
        kind,
        status: "downloading",
      },
    ]);
    setStatus(`Téléchargement de « ${catalog.label} » pour ${selectedCountry}…`);
    pushToast("info", `Téléchargement de « ${catalog.label} » en cours…`);

    try {
      const result = await safeFetchJson<{ dataset: { featureCount: number } }>(
        "/api/datasets/download",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ countryIso3: selectedCountry, kind }) }
      );
      if (!result.ok || !result.data) throw new Error(result.error || `HTTP ${result.status}`);
      const data = result.data;
      setDownloads((prev) => prev.map((d) => d.countryIso3 === selectedCountry && d.kind === kind ? { ...d, status: "done", message: `${data.dataset.featureCount} entités` } : d));
      pushToast("success", `« ${catalog.label} » téléchargé : ${data.dataset.featureCount} entités stockées en base.`);
      refreshDatasets();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDownloads((prev) => prev.map((d) => d.countryIso3 === selectedCountry && d.kind === kind ? { ...d, status: "error", message: msg } : d));
      pushToast("error", `Échec téléchargement : ${msg}`);
    }
  }

  async function handleLoadToMap(dataset: StoredDataset) {
    try {
      setStatus(`Chargement de « ${dataset.name} » sur la carte…`);
      const result = await safeFetchJson<{ geojson: GeoJSON.FeatureCollection }>(`/api/datasets?id=${dataset.id}`);
      if (!result.ok || !result.data) throw new Error(result.error || `HTTP ${result.status}`);
      const data = result.data;
      const geojson = data.geojson as GeoJSON.FeatureCollection;
      if (!geojson.features || geojson.features.length === 0) {
        pushToast("warning", "Ce dataset est vide.");
        return;
      }
      addLayer({
        name: dataset.name,
        geojson,
        source: "import",
        visible: true,
        featureCount: geojson.features.length,
        kind: dataset.kind === "hydrology" ? "hydrology" : "default",
      });
      pushToast("success", `${geojson.features.length} entités chargées sur la carte.`);
      setStatus(`${dataset.name} chargé.`);
    } catch (err) {
      pushToast("error", `Erreur chargement : ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Supprimer « ${name} » de la base de données ?`)) return;
    try {
      const result = await safeFetchJson(`/api/datasets?id=${id}`, { method: "DELETE" });
      if (!result.ok) throw new Error(result.error || `HTTP ${result.status}`);
      pushToast("success", `Dataset « ${name} » supprimé.`);
      refreshDatasets();
    } catch (err) {
      pushToast("error", `Erreur suppression : ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function handleImportFile() {
    if (!importFile || !importName.trim()) {
      pushToast("warning", "Veuillez saisir un nom et choisir un fichier.");
      return;
    }
    try {
      const text = await importFile.text();
      let geojson: GeoJSON.FeatureCollection;
      if (importFile.name.toLowerCase().endsWith(".kml")) {
        const { kmlToGeoJSON } = await import("@/lib/carto/kml");
        geojson = kmlToGeoJSON(text);
      } else {
        geojson = JSON.parse(text);
      }
      if (!geojson.features || geojson.features.length === 0) {
        pushToast("warning", "Fichier vide ou invalide.");
        return;
      }
      const result = await safeFetchJson<{ dataset: { featureCount: number } }>(
        "/api/datasets/import",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: importName, kind: importKind, countryIso3: importCountry, geojson, notes: `Importé depuis ${importFile.name}` }) }
      );
      if (!result.ok) throw new Error(result.error || `HTTP ${result.status}`);
      pushToast("success", `Dataset « ${importName} » importé (${geojson.features.length} entités).`);
      setImportOpen(false);
      setImportName("");
      setImportFile(null);
      refreshDatasets();
    } catch (err) {
      pushToast("error", `Erreur import : ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const country = COUNTRY_CATALOG.find((c) => c.iso3 === selectedCountry);

  return (
    <Panel
      title="Bibliothèque de données"
      description="Téléchargez et stockez des données géographiques libres par pays."
      icon={<Database className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        {/* Country selector with search */}
        <div>
          <Label htmlFor="country-select" className="text-[11px] text-muted-foreground">
            Pays / Zone géographique
          </Label>
          <Select value={selectedCountry} onValueChange={setSelectedCountry}>
            <SelectTrigger id="country-select" className="mt-1 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {/* Search input inside dropdown */}
              <div className="px-2 py-1.5 sticky top-0 bg-popover z-10 border-b">
                <Input
                  type="text"
                  placeholder="🔍 Rechercher un pays…"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  className="h-7 text-xs"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
              {Object.entries(countriesByRegion).map(([region, countries]) => (
                <div key={region}>
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                    {region} ({countries.length})
                  </div>
                  {countries.map((c) => (
                    <SelectItem key={c.iso3} value={c.iso3} className="text-sm">
                      {c.name} ({c.iso3})
                    </SelectItem>
                  ))}
                </div>
              ))}
              {filteredCountries.length === 0 && (
                <div className="px-3 py-2 text-[11px] text-muted-foreground">
                  Aucun pays trouvé pour « {countrySearch} »
                </div>
              )}
            </SelectContent>
          </Select>
          {country && (
            <p className="mt-1 text-[10px] text-muted-foreground">
              📍 {country.name} · bbox [{country.bbox.map((n) => n.toFixed(2)).join(", ")}]
            </p>
          )}
        </div>

        {/* Bulk download button */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="default"
            className="h-8 flex-1 gap-1.5 text-xs"
            disabled={bulkDownloading}
            onClick={handleBulkDownload}
          >
            {bulkDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {bulkDownloading
              ? `Téléchargement… (${bulkProgress?.done}/${bulkProgress?.total})`
              : "Tout télécharger"}
          </Button>
        </div>
        {bulkDownloading && bulkProgress?.current && (
          <div className="rounded-md bg-blue-50 p-1.5 dark:bg-blue-950/40">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-blue-700 dark:text-blue-300 truncate">
                {bulkProgress.current}
              </span>
              <span className="text-blue-700 dark:text-blue-300 font-mono">
                {bulkProgress.done}/{bulkProgress.total}
              </span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-blue-200 dark:bg-blue-900">
              <div
                className="h-full bg-blue-600 transition-all"
                style={{ width: `${(bulkProgress.done / bulkProgress.total) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Available datasets to download */}
        <div>
          <p className="text-[11px] font-medium text-muted-foreground mb-1">
            Données disponibles au téléchargement
          </p>
          <div className="flex flex-col gap-1">
            {DATASET_CATALOG.map((d) => {
              const isDownloading = downloads.some(
                (dl) =>
                  dl.countryIso3 === selectedCountry &&
                  dl.kind === d.kind &&
                  dl.status === "downloading"
              );
              const isDone = downloads.some(
                (dl) =>
                  dl.countryIso3 === selectedCountry &&
                  dl.kind === d.kind &&
                  dl.status === "done"
              );
              const isError = downloads.some(
                (dl) =>
                  dl.countryIso3 === selectedCountry &&
                  dl.kind === d.kind &&
                  dl.status === "error"
              );
              const alreadyStored = storedDatasets.some((s) => s.kind === d.kind);

              return (
                <div
                  key={d.kind}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-2 py-1.5",
                    alreadyStored && "bg-emerald-50/50 dark:bg-emerald-950/20"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] font-medium">
                        {d.label}
                      </span>
                      {alreadyStored && (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {d.description}
                    </p>
                    <p className="text-[10px] text-muted-foreground/70">
                      ≈ {d.approxSizeMB} MB · {d.source}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={d.autoDownload ? "outline" : "default"}
                    className="h-7 shrink-0 gap-1 text-[11px]"
                    disabled={isDownloading}
                    onClick={() => handleDownload(d.kind)}
                    title={d.autoDownload ? "Télécharger via Overpass" : "Télécharger shapefile depuis Geofabrik"}
                  >
                    {isDownloading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : d.autoDownload ? (
                      <Download className="h-3 w-3" />
                    ) : (
                      <ExternalLink className="h-3 w-3" />
                    )}
                    {d.autoDownload ? "Télécharger" : "Geofabrik"}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Stored datasets for selected country */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <p className="text-[11px] font-medium text-muted-foreground">
              Données stockées ({storedDatasets.length})
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 gap-1 text-[10px]"
              onClick={refreshDatasets}
              disabled={loadingList}
            >
              {loadingList ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <FolderOpen className="h-3 w-3" />
              )}
              Actualiser
            </Button>
          </div>
          <ScrollArea className="carto-scroll max-h-48">
            <div className="flex flex-col gap-1 pr-1">
              {storedDatasets.length === 0 ? (
                <p className="text-[11px] text-muted-foreground py-2 text-center">
                  Aucune donnée stockée pour ce pays.
                </p>
              ) : (
                storedDatasets.map((ds) => {
                  const freshness = getDataFreshness(ds.downloadedAt);
                  return (
                    <div
                      key={ds.id}
                      className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5"
                    >
                      <Layers className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <p className="truncate text-[11px] font-medium" title={ds.name}>
                            {ds.name}
                          </p>
                          <span
                            className={`shrink-0 rounded px-1 py-0 text-[8px] font-semibold ${
                              freshness.fresh
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                            }`}
                            title={`Téléchargé il y a ${freshness.daysOld} jour(s)`}
                          >
                            {freshness.label}
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          {ds.featureCount} ent. · {formatBytes(ds.sizeBytes)}
                        </p>
                      </div>
                      <button
                        onClick={() => handleLoadToMap(ds)}
                        className="shrink-0 rounded p-1 hover:bg-muted"
                        title="Charger sur la carte"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => handleDelete(ds.id, ds.name)}
                        className="shrink-0 rounded p-1 text-red-600 hover:bg-red-50"
                        title="Supprimer de la base"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Import custom dataset */}
        <Dialog open={importOpen} onOpenChange={setImportOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              <Upload className="h-3.5 w-3.5" />
              Importer un dataset personnalisé
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Importer un dataset en base</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 py-2">
              <div>
                <Label htmlFor="imp-name" className="text-[11px]">Nom du dataset</Label>
                <Input
                  id="imp-name"
                  value={importName}
                  onChange={(e) => setImportName(e.target.value)}
                  placeholder="Ex : Zones humides du lac de Bam"
                  className="mt-1 h-9 text-sm"
                />
              </div>
              <div>
                <Label htmlFor="imp-kind" className="text-[11px]">Type de données</Label>
                <Select value={importKind} onValueChange={setImportKind}>
                  <SelectTrigger id="imp-kind" className="mt-1 h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="custom" className="text-sm">Personnalisé</SelectItem>
                    {DATASET_CATALOG.map((d) => (
                      <SelectItem key={d.kind} value={d.kind} className="text-sm">
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="imp-country" className="text-[11px]">Pays / Zone</Label>
                <Select value={importCountry} onValueChange={setImportCountry}>
                  <SelectTrigger id="imp-country" className="mt-1 h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GLOBAL" className="text-sm">Mondial / Multizone</SelectItem>
                    {COUNTRY_CATALOG.map((c) => (
                      <SelectItem key={c.iso3} value={c.iso3} className="text-sm">
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="imp-file" className="text-[11px]">Fichier GeoJSON ou KML</Label>
                <Input
                  id="imp-file"
                  type="file"
                  accept=".geojson,.json,.kml"
                  onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                  className="mt-1 h-9 text-sm"
                />
              </div>
              <Button onClick={handleImportFile} className="gap-1.5">
                <Upload className="h-3.5 w-3.5" />
                Importer en base
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Info note */}
        <div className="rounded-md bg-blue-50 p-2 dark:bg-blue-950/40">
          <p className="text-[10px] leading-snug text-blue-700 dark:text-blue-300">
            💡 Les données téléchargées sont stockées localement dans la base de données de l'application. Elles restent disponibles hors connexion pour vos missions ultérieures.
          </p>
        </div>
      </div>
    </Panel>
  );
}
