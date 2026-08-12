// ============================================================
// API route: list all datasets stored in the local database
// ============================================================

import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const db = getDb();
    const url = new URL(req.url);
    const countryIso3 = url.searchParams.get("country");
    const kind = url.searchParams.get("kind");

    const where: { countryIso3?: string; kind?: string } = {};
    if (countryIso3) where.countryIso3 = countryIso3;
    if (kind) where.kind = kind;

    const datasets = await db.dataset.findMany({
      where,
      orderBy: { downloadedAt: "desc" },
      select: {
        id: true,
        name: true,
        kind: true,
        source: true,
        countryIso3: true,
        featureCount: true,
        sizeBytes: true,
        bbox: true,
        downloadedAt: true,
        notes: true,
      },
    });

    return NextResponse.json({ datasets, count: datasets.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur interne" },
      { status: 500 }
    );
  }
}
