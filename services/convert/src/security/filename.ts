const UNSAFE = /[\u0000-\u001F\u007F\u2028\u2029\\/:"*?<>|]/g;

export function sanitizeFilename(filename: string): string | null {
  const trimmed = filename.normalize("NFC").trim().replaceAll("\\", "/");
  const base = trimmed.split("/").pop() ?? "";
  if (!base || base === "." || base === "..") return null;
  const cleaned = base.replace(UNSAFE, "").replace(/^\.+/, "").trim().slice(0, 180);
  if (!cleaned || cleaned === "." || cleaned === "..") return null;
  return cleaned;
}

export function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : "";
}

export function outputName(sourceName: string, target: string): string {
  const safe = sanitizeFilename(sourceName) ?? "book";
  const dot = safe.lastIndexOf(".");
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  return `${stem}.${target}`;
}

export function contentDisposition(filename: string): string {
  const safe = sanitizeFilename(filename) ?? "book.bin";
  const ascii = /^[\x20-\x7E]+$/.test(safe) ? safe.replaceAll('"', "") : `book.${extensionOf(safe) || "bin"}`;
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}
