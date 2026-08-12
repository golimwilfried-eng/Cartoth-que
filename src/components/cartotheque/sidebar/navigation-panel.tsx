"use client";

import { type RefObject, useState } from "react";
import { Panel } from "./panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCartoStore } from "@/lib/store/carto-store";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  MapPin,
  Bookmark,
  BookmarkPlus,
  Trash2,
  Crosshair,
  Star,
  Navigation,
} from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

const PRESET_LOCATIONS = [
  { name: "Abidjan", lat: 5.36, lng: -4.008, zoom: 11 },
  { name: "Bouaké", lat: 7.69, lng: -5.03, zoom: 11 },
  { name: "Yamoussoukro", lat: 6.827, lng: -5.289, zoom: 11 },
  { name: "Korhogo", lat: 9.458, lng: -5.629, zoom: 11 },
  { name: "San-Pédro", lat: 4.748, lng: -6.636, zoom: 11 },
  { name: "Man", lat: 7.412, lng: -7.556, zoom: 11 },
];

export function NavigationPanel({ managerRef }: Props) {
  const bookmarks = useCartoStore((s) => s.bookmarks);
  const addBookmark = useCartoStore((s) => s.addBookmark);
  const removeBookmark = useCartoStore((s) => s.removeBookmark);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);

  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
  const [zoomInput, setZoomInput] = useState("12");
  const [bookmarkName, setBookmarkName] = useState("");

  function handleGoTo() {
    const lat = parseFloat(latInput);
    const lng = parseFloat(lngInput);
    const zoom = parseInt(zoomInput) || 12;
    if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      pushToast("warning", "Coordonnées invalides. Lat : -90 à 90, Lon : -180 à 180.");
      return;
    }
    managerRef.current?.setView(lat, lng, zoom);
    setStatus(`Carte centrée sur ${lat.toFixed(5)}, ${lng.toFixed(5)} (zoom ${zoom}).`);
    pushToast("success", `Position : ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
  }

  function handleGoToPreset(preset: typeof PRESET_LOCATIONS[0]) {
    managerRef.current?.setView(preset.lat, preset.lng, preset.zoom);
    setStatus(`Position : ${preset.name} (zoom ${preset.zoom}).`);
    pushToast("info", `Centre sur ${preset.name}`);
  }

  function handleSaveBookmark() {
    const center = managerRef.current?.getCenterAndZoom();
    if (!center) {
      pushToast("warning", "Impossible de récupérer la position actuelle.");
      return;
    }
    const name = bookmarkName.trim() || `Position ${bookmarks.length + 1}`;
    addBookmark({
      name,
      lat: center.lat,
      lng: center.lng,
      zoom: center.zoom,
    });
    pushToast("success", `Favori « ${name} » enregistré.`);
    setBookmarkName("");
  }

  function handleGoToBookmark(bm: typeof bookmarks[0]) {
    managerRef.current?.setView(bm.lat, bm.lng, bm.zoom);
    setStatus(`Favori « ${bm.name} » : ${bm.lat.toFixed(4)}, ${bm.lng.toFixed(4)}.`);
    pushToast("info", `Centre sur « ${bm.name} ».`);
  }

  return (
    <Panel
      title="Navigation & favoris"
      description="Aller à des coordonnées précises, enregistrer des positions."
      icon={<Navigation className="h-3.5 w-3.5" />}
    >
      <div className="flex flex-col gap-2">
        {/* Go to coordinates */}
        <div className="rounded-md border bg-muted/30 p-2">
          <Label className="text-[11px] font-medium text-foreground">
            Aller à des coordonnées
          </Label>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <div>
              <Label htmlFor="goto-lat" className="text-[10px] text-muted-foreground">
                Latitude
              </Label>
              <Input
                id="goto-lat"
                type="number"
                step="0.0001"
                min="-90"
                max="90"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                placeholder="Ex : 5.3600"
                className="h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="goto-lng" className="text-[10px] text-muted-foreground">
                Longitude
              </Label>
              <Input
                id="goto-lng"
                type="number"
                step="0.0001"
                min="-180"
                max="180"
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                placeholder="Ex : -4.0083"
                className="h-8 text-xs"
              />
            </div>
          </div>
          <div className="mt-1.5">
            <Label htmlFor="goto-zoom" className="text-[10px] text-muted-foreground">
              Niveau de zoom (1-19)
            </Label>
            <Input
              id="goto-zoom"
              type="number"
              min="1"
              max="19"
              value={zoomInput}
              onChange={(e) => setZoomInput(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <Button
            size="sm"
            className="mt-1.5 w-full gap-1.5 text-xs"
            disabled={!latInput || !lngInput}
            onClick={handleGoTo}
          >
            <Crosshair className="h-3.5 w-3.5" />
            Y aller
          </Button>
        </div>

        {/* Quick presets */}
        <div>
          <p className="text-[11px] font-medium text-muted-foreground mb-1">
            Villes principales (Côte d'Ivoire)
          </p>
          <div className="grid grid-cols-3 gap-1">
            {PRESET_LOCATIONS.map((p) => (
              <button
                key={p.name}
                onClick={() => handleGoToPreset(p)}
                className="rounded border bg-card px-1 py-1 text-[10px] font-medium hover:bg-muted/60 transition-colors"
                title={`${p.name} (${p.lat}, ${p.lng})`}
              >
                <MapPin className="mr-0.5 inline h-2.5 w-2.5" />
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {/* Save current position as bookmark */}
        <div className="rounded-md border bg-muted/30 p-2">
          <Label htmlFor="bookmark-name" className="text-[11px] font-medium text-foreground">
            Enregistrer la position actuelle
          </Label>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Input
              id="bookmark-name"
              value={bookmarkName}
              onChange={(e) => setBookmarkName(e.target.value)}
              placeholder="Ex : Site d'étude Korhogo"
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8 shrink-0 gap-1 text-xs"
              onClick={handleSaveBookmark}
              title="Enregistrer comme favori"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Bookmarks list */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <p className="text-[11px] font-medium text-muted-foreground">
              Favoris ({bookmarks.length})
            </p>
          </div>
          <ScrollArea className="carto-scroll max-h-32">
            <div className="flex flex-col gap-1 pr-1">
              {bookmarks.length === 0 ? (
                <p className="text-[11px] text-muted-foreground py-2 text-center">
                  Aucun favori enregistré.
                </p>
              ) : (
                bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center gap-1.5 rounded-md border bg-card px-1.5 py-1"
                  >
                    <Star className="h-3 w-3 shrink-0 text-amber-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10px] font-medium" title={bm.name}>
                        {bm.name}
                      </p>
                      <p className="text-[9px] text-muted-foreground font-mono">
                        {bm.lat.toFixed(3)}, {bm.lng.toFixed(3)} · z{bm.zoom}
                      </p>
                    </div>
                    <button
                      onClick={() => handleGoToBookmark(bm)}
                      className="shrink-0 rounded p-1 hover:bg-muted"
                      title="Y aller"
                    >
                      <Crosshair className="h-2.5 w-2.5" />
                    </button>
                    <button
                      onClick={() => removeBookmark(bm.id)}
                      className="shrink-0 rounded p-1 text-red-600 hover:bg-red-50"
                      title="Supprimer"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </div>
    </Panel>
  );
}
