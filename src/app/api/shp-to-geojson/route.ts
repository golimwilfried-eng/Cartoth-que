// ============================================================
// API route: Convert Shapefile (.shp + .dbf + .prj) to GeoJSON
// ============================================================

import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const shpFile = formData.get("shp") as File | null;
    const dbfFile = formData.get("dbf") as File | null;
    const prjFile = formData.get("prj") as File | null;

    if (!shpFile) return NextResponse.json({ error: "Fichier .shp manquant" }, { status: 400 });

    const shpBuffer = await shpFile.arrayBuffer();
    const dbfBuffer = dbfFile ? await dbfFile.arrayBuffer() : null;
    const prjText = prjFile ? await prjFile.text() : null;

    let geojson: any;
    try {
      const shpModule: any = await import("shpjs");
      const shp = shpModule.default || shpModule;
      const shpBuf = Buffer.from(shpBuffer);
      const dbfBuf = dbfBuffer ? Buffer.from(dbfBuffer) : undefined;

      if (dbfBuf) {
        geojson = await shp.combine([shp.parseShp(shpBuf, prjText || undefined), shp.parseDbf(dbfBuf)]);
      } else {
        geojson = { type: "FeatureCollection", features: shp.parseShp(shpBuf, prjText || undefined).map((geom: any) => ({ type: "Feature", properties: {}, geometry: geom })) };
      }
    } catch (parseErr) {
      try {
        const shpModule: any = await import("shpjs");
        const shp = shpModule.default || shpModule;
        geojson = await shp(Buffer.from(shpBuffer));
      } catch (err2) {
        throw new Error(`Échec parsing shapefile: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
      }
    }

    if (geojson.type === "Feature") geojson = { type: "FeatureCollection", features: [geojson] };
    if (!geojson.features || !Array.isArray(geojson.features)) geojson = { type: "FeatureCollection", features: [] };

    return NextResponse.json({ success: true, geojson, featureCount: geojson.features.length });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur interne" }, { status: 500 });
  }
}
