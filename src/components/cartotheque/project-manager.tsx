"use client";

import { useState } from "react";
import { useCartoStore } from "@/lib/store/carto-store";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Save, FolderOpen, Trash2, Upload, FileBox } from "lucide-react";
import { downloadBlob, safeFilename } from "@/lib/carto/download";
import type { BaseLayerKey } from "@/lib/carto/types";

const VALID_BASE_LAYERS: BaseLayerKey[] = ["osm", "satellite", "topo", "dark"];
function isValidBaseLayer(v: string): v is BaseLayerKey {
  return (VALID_BASE_LAYERS as string[]).includes(v);
}

interface SavedProject {
  id: string;
  name: string;
  createdAt: number;
  data: {
    layers: any[];
    zone: any;
    bookmarks: any[];
    baseLayer: string;
    printConfig: any;
    center: { lat: number; lng: number; zoom: number } | null;
  };
}

const STORAGE_KEY = "cartotheque-projects";

function getProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveProjects(projects: SavedProject[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

interface Props {
  managerRef: React.RefObject<any>;
}

export function ProjectManager({ managerRef }: Props) {
  const [open, setOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const layers = useCartoStore((s) => s.layers);
  const zone = useCartoStore((s) => s.zone);
  const bookmarks = useCartoStore((s) => s.bookmarks);
  const baseLayer = useCartoStore((s) => s.baseLayer);
  const printConfig = useCartoStore((s) => s.printConfig);
  const addLayer = useCartoStore((s) => s.addLayer);
  const setZone = useCartoStore((s) => s.setZone);
  const addBookmark = useCartoStore((s) => s.addBookmark);
  const setBaseLayer = useCartoStore((s) => s.setBaseLayer);
  const setLayerColor = useCartoStore((s) => s.setLayerColor);
  const setPrintConfig = useCartoStore((s) => s.setPrintConfig);
  const clearAllLayers = useCartoStore((s) => s.clearAllLayers);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);

  function handleSave() {
    if (!projectName.trim()) {
      pushToast("warning", "Saisissez un nom de projet.");
      return;
    }
    const center = managerRef.current?.getCenterAndZoom() || null;
    const project: SavedProject = {
      id: `proj_${Date.now()}`,
      name: projectName.trim(),
      createdAt: Date.now(),
      data: {
        layers: layers.map((l) => ({
          name: l.name,
          color: l.color,
          visible: l.visible,
          geojson: l.geojson,
          source: l.source,
          featureCount: l.featureCount,
          kind: l.kind,
        })),
        zone: zone,
        bookmarks: bookmarks,
        baseLayer: baseLayer,
        printConfig: printConfig,
        center: center,
      },
    };
    const all = getProjects();
    all.unshift(project);
    saveProjects(all);
    setProjects(all);
    pushToast("success", `Projet « ${projectName} » sauvegardé (${layers.length} couches).`);
    setProjectName("");
  }

  function handleLoad(proj: SavedProject) {
    clearAllLayers();
    const d = proj.data;
    // Restore layers (addLayer génère une nouvelle couleur ; on restaure
    // ensuite la couleur d'origine sauvegardée pour ne pas la perdre)
    for (const l of d.layers) {
      const newId = addLayer({
        name: l.name,
        visible: l.visible,
        geojson: l.geojson,
        source: l.source,
        featureCount: l.featureCount,
        kind: l.kind,
      });
      if (l.color) setLayerColor(newId, l.color);
    }
    // Restore zone
    if (d.zone) setZone(d.zone);
    // Restore base layer (donnée issue du localStorage : on valide avant usage)
    if (d.baseLayer && isValidBaseLayer(d.baseLayer)) setBaseLayer(d.baseLayer);
    // Restore print config
    if (d.printConfig) setPrintConfig(d.printConfig);
    // Restore center
    const center = d.center;
    if (center) {
      setTimeout(() => {
        managerRef.current?.setView(center.lat, center.lng, center.zoom);
      }, 500);
    }
    pushToast("success", `Projet « ${proj.name} » chargé (${d.layers.length} couches).`);
    setStatus(`Projet chargé : ${proj.name}`);
    setOpen(false);
  }

  function handleDelete(id: string, name: string) {
    if (!confirm(`Supprimer le projet « ${name} » ?`)) return;
    const all = getProjects().filter((p) => p.id !== id);
    saveProjects(all);
    setProjects(all);
    pushToast("info", `Projet « ${name} » supprimé.`);
  }

  function handleExport(proj: SavedProject) {
    downloadBlob(
      JSON.stringify(proj, null, 2),
      `${safeFilename(proj.name)}.cartoproj.json`,
      "application/json"
    );
    pushToast("success", `Projet exporté : ${proj.name}`);
  }

  function openDialog() {
    setProjects(getProjects());
    setOpen(true);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" onClick={openDialog} className="gap-1.5 text-xs" title="Projets">
          <FolderOpen className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Projets</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileBox className="h-4 w-4" />
            Gestionnaire de projets
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3 py-2">
          {/* Save section */}
          <div className="rounded-md border p-2">
            <Label className="text-[11px] font-medium">Sauvegarder le projet actuel</Label>
            <div className="mt-1.5 flex gap-1.5">
              <Input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Ex: EIES Korhogo 2026"
                className="h-8 text-xs"
                onKeyDown={(e) => e.key === "Enter" && handleSave()}
              />
              <Button size="sm" className="h-8 shrink-0 gap-1 text-xs" onClick={handleSave}>
                <Save className="h-3.5 w-3.5" />
                Sauver
              </Button>
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              {layers.length} couche(s) · {bookmarks.length} favori(s)
            </p>
          </div>

          {/* Saved projects */}
          <div>
            <p className="text-[11px] font-medium text-muted-foreground mb-1">Projets sauvegardés ({projects.length})</p>
            <ScrollArea className="carto-scroll max-h-48">
              <div className="flex flex-col gap-1 pr-1">
                {projects.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground py-3 text-center">Aucun projet sauvegardé.</p>
                ) : (
                  projects.map((p) => (
                    <div key={p.id} className="flex items-center gap-1.5 rounded-md border bg-card px-2 py-1.5">
                      <FolderOpen className="h-3 w-3 shrink-0 text-emerald-600" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium" title={p.name}>{p.name}</p>
                        <p className="text-[9px] text-muted-foreground">
                          {p.data.layers.length} couche(s) · {new Date(p.createdAt).toLocaleDateString("fr-FR")}
                        </p>
                      </div>
                      <button onClick={() => handleLoad(p)} className="shrink-0 rounded p-1 hover:bg-muted" title="Charger">
                        <Upload className="h-3 w-3" />
                      </button>
                      <button onClick={() => handleExport(p)} className="shrink-0 rounded p-1 hover:bg-muted" title="Exporter">
                        <Save className="h-3 w-3" />
                      </button>
                      <button onClick={() => handleDelete(p.id, p.name)} className="shrink-0 rounded p-1 text-red-600 hover:bg-red-50" title="Supprimer">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
