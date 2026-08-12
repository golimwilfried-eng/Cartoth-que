// ============================================================
// API route: list available countries from catalog
// ============================================================

import { NextResponse } from "next/server";
import { COUNTRY_CATALOG } from "@/lib/carto/data-catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    countries: COUNTRY_CATALOG,
    count: COUNTRY_CATALOG.length,
  });
}
