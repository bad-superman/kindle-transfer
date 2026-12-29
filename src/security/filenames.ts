import { ALLOWED_EXTENSIONS } from "../constants";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeFilename(filename: string): string | null {
  const trimmed = filename.trim().replaceAll("\\", "/");
  const base = trimmed.split("/").pop() ?? "";
  if (!base || base === "." || base === "..") {
    return null;
  }
  const cleaned = base.replace(/[^\w.\- ()[\]]+/g, "_").slice(0, 180);
  if (!cleaned || cleaned.startsWith(".")) {
    return null;
  }
  const lower = cleaned.toLowerCase();
  const allowed = ALLOWED_EXTENSIONS.some((extension) => lower.endsWith(extension));
  return allowed ? cleaned : null;
}

export function asciiDownloadName(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return ascii || "book.bin";
}

export function fileExtension(filename: string): string {
  const index = filename.lastIndexOf(".");
  return index === -1 ? "" : filename.slice(index).toLowerCase();
}
