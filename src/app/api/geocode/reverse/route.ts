import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const lat = req.nextUrl.searchParams.get("lat");
  const lng = req.nextUrl.searchParams.get("lng");

  if (!lat || !lng) {
    return NextResponse.json({ error: "lat and lng required" }, { status: 400 });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=fr&zoom=14`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "CartothequeKankyo/1.0",
        "Accept-Language": "fr",
      },
    });
    if (!res.ok) {
      return NextResponse.json({ error: `Nominatim HTTP ${res.status}` }, { status: res.status });
    }
    const data = await res.json();
    const displayName = data.display_name || data.name || "Lieu inconnu";
    return NextResponse.json({ displayName, raw: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur" },
      { status: 500 }
    );
  }
}
