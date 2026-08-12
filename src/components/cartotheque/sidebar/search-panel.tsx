"use client";

import { useState, type RefObject } from "react";
import { Panel } from "./panel";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useCartoStore } from "@/lib/store/carto-store";
import { Search, Loader2, MapPin } from "lucide-react";

interface Props {
  managerRef: RefObject<any>;
}

export function SearchPanel({ managerRef }: Props) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const pushToast = useCartoStore((s) => s.pushToast);
  const setStatus = useCartoStore((s) => s.setStatus);

  async function handleSearch() {
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setStatus(`Recherche de « ${q} »…`);
    try {
      const result = await managerRef.current?.searchPlace(q);
      if (!result) {
        pushToast("warning", `Aucun résultat pour « ${q} ».`);
        setStatus(`Aucun résultat pour « ${q} ».`);
      } else {
        pushToast("success", `Localisé : ${result.displayName.slice(0, 60)}…`);
        setStatus(`Zoomé sur : ${result.displayName}`);
      }
    } catch (err) {
      pushToast(
        "error",
        `Erreur de recherche : ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Panel
      title="Recherche de lieu"
      description="Géocodage par Nominatim (OpenStreetMap)"
      icon={<Search className="h-3.5 w-3.5" />}
    >
      <div className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSearch();
          }}
          placeholder="Ex : Korhogo, Côte d'Ivoire"
          className="h-9 text-sm"
        />
        <Button
          size="sm"
          onClick={handleSearch}
          disabled={loading || !query.trim()}
          className="h-9 shrink-0"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <MapPin className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        Appuyez sur Entrée pour lancer la recherche.
      </p>
    </Panel>
  );
}
