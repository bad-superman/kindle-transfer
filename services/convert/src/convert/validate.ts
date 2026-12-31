import { inflateRawSync } from "node:zlib";

export type ValidateResult = { ok: true } | { ok: false; code: "invalid_file" | "drm_protected" };

const FONT_EXT = /\.(otf|ttf|woff|woff2)$/i;

export function validateSource(ext: string, bytes: Buffer): ValidateResult {
  if (ext === "epub" || ext === "docx") return validateZip(ext, bytes);
  if (ext === "mobi" || ext === "azw" || ext === "azw3") {
    if (bytes.length < 68 || bytes.subarray(60, 68).toString("ascii") !== "BOOKMOBI") {
      return { ok: false, code: "invalid_file" };
    }
    return { ok: true };
  }
  if (ext === "fb2") {
    const text = bytes.subarray(0, Math.min(bytes.length, 4096)).toString("utf8");
    if (!text.includes("<FictionBook")) return { ok: false, code: "invalid_file" };
    return { ok: true };
  }
  if (ext === "txt") {
    if (bytes.includes(0)) return { ok: false, code: "invalid_file" };
    return { ok: true };
  }
  return { ok: false, code: "invalid_file" };
}

function validateZip(ext: string, bytes: Buffer): ValidateResult {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return { ok: false, code: "invalid_file" };
  let entries: ZipEntry[];
  try {
    entries = readZipEntries(bytes);
  } catch {
    return { ok: false, code: "invalid_file" };
  }
  if (entries.length === 0 || entries.length > 5000) return { ok: false, code: "invalid_file" };
  let total = 0;
  for (const entry of entries) {
    if (entry.name.startsWith("/") || entry.name.includes("..")) return { ok: false, code: "invalid_file" };
    total += entry.uncompressedSize;
  }
  if (total > 500 * 1024 * 1024) return { ok: false, code: "invalid_file" };
  if (ext === "epub") {
    if (!entries.some((entry) => entry.name === "mimetype")) return { ok: false, code: "invalid_file" };
    const encryption = entries.find((entry) => entry.name === "META-INF/encryption.xml");
    if (encryption) {
      const xml = readEntry(bytes, encryption).toString("utf8");
      if (hasNonFontEncryption(xml)) return { ok: false, code: "drm_protected" };
    }
  }
  return { ok: true };
}

function hasNonFontEncryption(xml: string): boolean {
  const refs = [...xml.matchAll(/URI\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1] ?? "");
  if (refs.length === 0) return true;
  return refs.some((uri) => !FONT_EXT.test(uri));
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

function readZipEntries(bytes: Buffer): ZipEntry[] {
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 65535; i -= 1) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("no eocd");
  const count = bytes.readUInt16LE(eocd + 10);
  let offset = bytes.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50) throw new Error("bad central");
    const method = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const uncompressedSize = bytes.readUInt32LE(offset + 24);
    const nameLen = bytes.readUInt16LE(offset + 28);
    const extraLen = bytes.readUInt16LE(offset + 30);
    const commentLen = bytes.readUInt16LE(offset + 32);
    const localOffset = bytes.readUInt32LE(offset + 42);
    const name = bytes.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    entries.push({ name, method, compressedSize, uncompressedSize, localOffset });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function readEntry(bytes: Buffer, entry: ZipEntry): Buffer {
  const nameLen = bytes.readUInt16LE(entry.localOffset + 26);
  const extraLen = bytes.readUInt16LE(entry.localOffset + 28);
  const start = entry.localOffset + 30 + nameLen + extraLen;
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return Buffer.from(data);
  if (entry.method === 8) return inflateRawSync(data);
  throw new Error("unsupported zip method");
}
