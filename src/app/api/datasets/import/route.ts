// ============================================================
// API route: import a custom GeoJSON file into the local database
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { COUNTRY_CATALOG } from "@/lib/carto/data-catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const db = getDb();
    const body = await req.json();
    const {
      name,
      kind,
      countryIso3,
      geojson,
      notes,
    } = body as {
      name: string;
      kind: string;
      countryIso3: string;
      geojson: GeoJSON.FeatureCollection;
      notes?: string;
    };

    if (!name || !kind || !countryIso3 || !geojson) {
      return NextResponse.json(
        { error: "name, kind, countryIso3, geojson are required" },
        { status: 400 }
      );
    }

    if (!geojson.features || !Array.isArray(geojson.features)) {
      return NextResponse.json(
        { error: "geojson must be a valid FeatureCollection" },
        { status: 400 }
      );
    }

    // Validate country (or allow "GLOBAL")
    if (countryIso3 !== "GLOBAL") {
      const country = COUNTRY_CATALOG.find((c) => c.iso3 === countryIso3);
      if (!country) {
        return NextResponse.json(
          { error: `Pays inconnu : ${countryIso3}` },
          { status: 400 }
        );
      }
      // Ensure country exists in DB
      await db.country.upsert({
        where: { iso3: country.iso3 },
        create: {
          iso3: country.iso3,
          iso2: country.iso2,
          name: country.name,
          nameEn: country.nameEn,
          bbox: JSON.stringify(country.bbox),
          region: country.region,
        },
        update: {},
      });
    } else {
      // Ensure "GLOBAL" pseudo-country exists
      await db.country.upsert({
        where: { iso3: "GLOBAL" },
        create: {
          iso3: "GLOBAL",
          iso2: "XX",
          name: "Mondial / Multizone",
          nameEn: "Global / Multi-zone",
          bbox: JSON.stringify([-180, -90, 180, 90]),
          region: "Mondial",
        },
        update: {},
      });
    }

    // Compute bbox of features
    let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
    function walkCoords(coords: any) {
      if (typeof coords[0] === "number") {
        const [lon, lat] = coords;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lon < minLng) minLng = lon;
        if (lon > maxLng) maxLng = lon;
      } else {
        for (const c of coords) walkCoords(c);
      }
    }
    for (const f of geojson.features) {
      if (f.geometry) walkCoords((f.geometry as any).coordinates);
    }
    const featBbox = isFinite(minLat)
      ? JSON.stringify([minLng, minLat, maxLng, maxLat])
      : null;

    const geojsonStr = JSON.stringify(geojson);

    const dataset = await db.dataset.create({
      data: {
        name,
        kind,
        source: "custom_import",
        countryIso3,
        featureCount: geojson.features.length,
        sizeBytes: Buffer.byteLength(geojsonStr, "utf8"),
        bbox: featBbox,
        geojson: geojsonStr,
        notes: notes || "Importé par l'utilisateur",
      },
    });

    return NextResponse.json({
      success: true,
      dataset: {
        id: dataset.id,
        name: dataset.name,
        kind: dataset.kind,
        countryIso3: dataset.countryIso3,
        featureCount: dataset.featureCount,
        sizeBytes: dataset.sizeBytes,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur interne" },
      { status: 500 }
    );
  }
}
