import { ALLOWED_EXTENSIONS } from "../constants";

const UNSAFE_FILENAME_CHARS = /[\u0000-\u001F\u007F\u2028\u2029\\/:"*?<>|]/g;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeFilename(filename: string): string | null {
  const trimmed = filename.normalize("NFC").trim().replaceAll("\\", "/");
  const base = trimmed.split("/").pop() ?? "";
  if (!base || base === "." || base === "..") {
    return null;
  }
  const cleaned = base.replace(UNSAFE_FILENAME_CHARS, "").replace(/^\.+/, "").trim().slice(0, 180);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return null;
  }
  const extension = allowedExtension(cleaned);
  if (!extension || cleaned.length <= extension.length) {
    return null;
  }
  return cleaned;
}

export function asciiDownloadName(filename: string): string {
  const extension = allowedExtension(filename) ?? "";
  const ascii = filename
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\;\r\n]/g, "_")
    .trim();
  const stem = ascii.slice(0, Math.max(0, ascii.length - extension.length));
  if (!ascii || !/[A-Za-z0-9]/.test(stem)) {
    return `book${extension || ".bin"}`;
  }
  return ascii;
}

export function contentDisposition(filename: string): string {
  const safeName = sanitizeFilename(filename) ?? `book${allowedExtension(filename) ?? ".bin"}`;
  const ascii = asciiDownloadName(safeName);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${rfc5987Encode(safeName)}`;
}

function rfc5987Encode(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (char) => {
    return `%${char.charCodeAt(0).toString(16).toUpperCase()}`;
  });
}

export function fileExtension(filename: string): string {
  const index = filename.lastIndexOf(".");
  return index === -1 ? "" : filename.slice(index).toLowerCase();
}

function allowedExtension(filename: string): string | null {
  const lower = filename.toLowerCase();
  return ALLOWED_EXTENSIONS.find((extension) => lower.endsWith(extension)) ?? null;
}
