"use client";

import { useEffect, useState, useCallback } from "react";

export interface StoredDataset {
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

interface UseDataLibraryOptions {
  /** Filter by country ISO3 */
  countryIso3?: string;
  /** Filter by dataset kind */
  kind?: string;
}

/**
 * Hook to fetch stored datasets from the local database via API.
 * Returns the list, loading state, and a refresh function.
 */
export function useDataLibrary(opts: UseDataLibraryOptions = {}) {
  const [datasets, setDatasets] = useState<StoredDataset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (opts.countryIso3) params.set("country", opts.countryIso3);
      if (opts.kind) params.set("kind", opts.kind);
      const res = await fetch(`/api/datasets/list?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDatasets(data.datasets || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setDatasets([]);
    } finally {
      setLoading(false);
    }
  }, [opts.countryIso3, opts.kind]);

  useEffect(() => {
    // Récupération au montage / changement de paramètres (pays, type) :
    // schéma standard "fetch au changement de dépendance", gardé par [refresh].
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  return { datasets, loading, error, refresh };
}

/**
 * Fetch all stored datasets of a given kind (across all countries).
 * Used by panels that need to check if a specific dataset type
 * is already available in the library.
 */
export function useStoredDatasetsByKind(kind: string) {
  const [datasets, setDatasets] = useState<StoredDataset[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/datasets/list?kind=${kind}`);
      if (!res.ok) return;
      const data = await res.json();
      setDatasets(data.datasets || []);
    } catch {
      setDatasets([]);
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    // Récupération au montage / changement de paramètres (pays, type) :
    // schéma standard "fetch au changement de dépendance", gardé par [refresh].
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  return { datasets, loading, refresh };
}

/**
 * Load a dataset from the library onto the map.
 * Returns the GeoJSON or null on error.
 */
export async function loadDatasetFromLibrary(
  datasetId: string
): Promise<GeoJSON.FeatureCollection | null> {
  try {
    const res = await fetch(`/api/datasets?id=${datasetId}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.geojson as GeoJSON.FeatureCollection;
  } catch {
    return null;
  }
}
