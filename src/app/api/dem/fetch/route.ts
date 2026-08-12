// ============================================================
// API route: Fetch elevation grid from Open-Meteo Elevation API
// Server-side proxy to avoid CORS and add caching/retry.
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { fetchElevationGrid } from "@/lib/carto/dem";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { bbox, resolution } = body as {
      bbox: [number, number, number, number];
      resolution?: number;
    };

    if (!Array.isArray(bbox) || bbox.length !== 4) {
      return NextResponse.json(
        { error: "bbox must be [west, south, east, north]" },
        { status: 400 }
      );
    }

    const [w, s, e, n] = bbox;
    if (
      typeof w !== "number" || typeof s !== "number" ||
      typeof e !== "number" || typeof n !== "number" ||
      w >= e || s >= n || w < -180 || e > 180 || s < -90 || n > 90
    ) {
      return NextResponse.json(
        { error: "Invalid bbox coordinates" },
        { status: 400 }
      );
    }

    // Limit bbox size to prevent excessive requests
    const bboxArea = Math.abs(e - w) * Math.abs(n - s);
    if (bboxArea > 4) {
      return NextResponse.json(
        { error: `Bbox trop grande (${bboxArea.toFixed(2)} deg²). Maximum 4 deg².` },
        { status: 400 }
      );
    }

    const res = Math.min(resolution || 10, 10);
    const grid = await fetchElevationGrid(bbox as [number, number, number, number], res);

    return NextResponse.json({
      success: true,
      grid,
      stats: {
        minElevation: Math.min(...grid.elevations.flat()),
        maxElevation: Math.max(...grid.elevations.flat()),
        cellCount: grid.rows * grid.cols,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur interne" },
      { status: 500 }
    );
  }
}
