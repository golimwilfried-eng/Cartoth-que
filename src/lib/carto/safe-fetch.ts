// ============================================================
// Safe fetch helpers — robust JSON parsing with HTML error detection
// ============================================================

export async function safeFetchJson<T = unknown>(
  url: string,
  options?: RequestInit
): Promise<{ ok: boolean; data?: T; error?: string; status: number }> {
  let res: Response;
  try {
    res = await fetch(url, options);
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? `Erreur réseau : ${err.message}` : "Erreur réseau inconnue",
    };
  }

  const text = await res.text();
  const trimmed = text.trim();

  if (trimmed.startsWith("<") || trimmed.startsWith("<!DOCTYPE")) {
    const titleMatch = trimmed.match(/<title>([^<]*)<\/title>/i);
    const h1Match = trimmed.match(/<h1[^>]*>([^<]*)<\/h1>/i);
    const errorMsg = titleMatch?.[1] || h1Match?.[1] || `Le serveur a renvoyé une page HTML au lieu de JSON (HTTP ${res.status})`;
    return { ok: false, status: res.status, error: errorMsg };
  }

  let data: T;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, status: res.status, error: `Réponse non-JSON : ${text.slice(0, 200)}` };
  }

  if (!res.ok) {
    const errMsg = (data as any)?.error || (data as any)?.message || `HTTP ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  }

  return { ok: true, status: res.status, data };
}
