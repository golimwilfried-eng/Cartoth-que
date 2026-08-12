// ============================================================
// API route: get a single dataset's GeoJSON by ID
// (used by the frontend to load a stored dataset onto the map)
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id parameter required" }, { status: 400 });
    }
    const dataset = await db.dataset.findUnique({ where: { id } });
    if (!dataset) {
      return NextResponse.json({ error: "Dataset introuvable" }, { status: 404 });
    }
    return NextResponse.json({
      id: dataset.id,
      name: dataset.name,
      kind: dataset.kind,
      source: dataset.source,
      countryIso3: dataset.countryIso3,
      featureCount: dataset.featureCount,
      sizeBytes: dataset.sizeBytes,
      bbox: dataset.bbox,
      geojson: JSON.parse(dataset.geojson),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur interne" },
      { status: 500 }
    );
  }
}

// DELETE dataset by id
export async function DELETE(req: NextRequest) {
  try {
    const db = getDb();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id parameter required" }, { status: 400 });
    }
    await db.dataset.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur interne" },
      { status: 500 }
    );
  }
}
