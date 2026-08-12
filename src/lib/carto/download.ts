// ============================================================
// File download helpers
// ============================================================

export function downloadBlob(
  content: string | Blob,
  filename: string,
  mime: string
): void {
  const blob =
    content instanceof Blob
      ? content
      : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Sanitise a free-form string into a filesystem-safe filename. */
export function safeFilename(s: string): string {
  return s.replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "export";
}

/** Format a JS Date as YYYY-MM-DD for filenames. */
export function dateStamp(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
