// ============================================================
// API route: Get elevation for a single point
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { fetchPointElevation } from "@/lib/carto/dem";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const lat = parseFloat(req.nextUrl.searchParams.get("lat") || "");
    const lng = parseFloat(req.nextUrl.searchParams.get("lng") || "");

    if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return NextResponse.json(
        { error: "lat and lng must be valid coordinates" },
        { status: 400 }
      );
    }

    const elevation = await fetchPointElevation(lat, lng);
    if (elevation === null) {
      return NextResponse.json(
        { error: "Unable to fetch elevation for this point" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      lat,
      lng,
      elevation,
      source: "Open-Meteo Elevation API (SRTM-based)",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur interne" },
      { status: 500 }
    );
  }
}
