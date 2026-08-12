// ============================================================
// API route: proxy to Overpass API
// Avoids CORS issues, adds timeout / endpoint rotation / retry.
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { buildOverpassQuery, validateBbox } from "@/lib/carto/overpass";
import { THEMATIC_LAYERS } from "@/lib/carto/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Allow up to 5 minutes for big queries (with retries)
export const maxDuration = 300;

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchOverpassOnce(
  url: string,
  query: string,
  signal: AbortSignal
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "CartothequeKankyo/1.0",
      },
      body: "data=" + encodeURIComponent(query),
      signal,
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status} from ${url}` };
    }
    // Overpass sometimes returns XML error envelopes with HTTP 200
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("xml") || ct.includes("html")) {
      const text = await res.text();
      // Try to extract the error message
      const m = text.match(/Error[^<]*:\s*([^<]+)/i);
      return {
        ok: false,
        error: m ? m[1].trim() : "Overpass returned an XML error",
      };
    }
    const data = await res.json();
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const bbox = body?.bbox;
    const thematic: keyof typeof THEMATIC_LAYERS | undefined = body?.thematic;
    const rawQuery: string | undefined = body?.query;

    let query: string;
    if (rawQuery) {
      query = rawQuery;
    } else {
      if (
        !Array.isArray(bbox) ||
        bbox.length !== 4 ||
        !bbox.every((n: unknown) => typeof n === "number")
      ) {
        return NextResponse.json(
          { error: "bbox must be [s, w, n, e] numbers" },
          { status: 400 }
        );
      }
      if (!thematic || !(thematic in THEMATIC_LAYERS)) {
        return NextResponse.json(
          { error: "thematic must be one of admin, hydrologie, occupation_sol, routes, bati" },
          { status: 400 }
        );
      }
      const v = validateBbox(bbox as [number, number, number, number]);
      if (!v.ok) {
        return NextResponse.json({ error: v.reason }, { status: 400 });
      }
      query = buildOverpassQuery(
        bbox as [number, number, number, number],
        thematic
      );
    }

    // Try each endpoint, with up to 2 attempts per endpoint and a small delay
    const attempts: string[] = [];
    for (let round = 0; round < 2; round++) {
      for (const url of ENDPOINTS) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60_000);
        try {
          const result = await fetchOverpassOnce(url, query, controller.signal);
          if (result.ok && result.data) {
            return NextResponse.json(result.data);
          }
          attempts.push(`${url} (round ${round + 1}): ${result.error}`);
        } finally {
          clearTimeout(timeout);
        }
      }
      // Wait before retrying all endpoints
      if (round === 0) await sleep(2000);
    }

    return NextResponse.json(
      {
        error:
          "Overpass API temporairement indisponible (serveurs surchargés). Réessayez dans quelques secondes.",
        details: attempts,
      },
      { status: 502 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur interne" },
      { status: 500 }
    );
  }
}
