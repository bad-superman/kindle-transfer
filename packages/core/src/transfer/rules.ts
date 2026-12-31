import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_BYTES,
  MAX_FILES_PER_SESSION,
  MAX_SESSION_BYTES,
  OLD_KINDLE_DOWNLOAD_EXTENSIONS,
} from "../../../shared/transfer-limits";

export function fileExtension(name: string): string {
  const base = name.normalize("NFC").trim().split(/[/\\]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot).toLowerCase() : "";
}

export function oldKindleCannotDownload(name: string): boolean {
  const ext = fileExtension(name);
  return ext === ".epub" || ext === ".pdf";
}

export function precheckFile(input: {
  name: string;
  size: number;
  currentCount: number;
  currentBytes: number;
}): string | null {
  const ext = fileExtension(input.name);
  if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
    return "file_type_not_allowed";
  }
  if (input.size <= 0) {
    return "file_empty";
  }
  if (input.size > MAX_FILE_BYTES) {
    return "file_too_large";
  }
  if (input.currentCount >= MAX_FILES_PER_SESSION) {
    return "too_many_files";
  }
  if (input.currentBytes + input.size > MAX_SESSION_BYTES) {
    return "session_quota_exceeded";
  }
  return null;
}

export function canOldKindleDownload(name: string): boolean {
  const ext = fileExtension(name);
  return OLD_KINDLE_DOWNLOAD_EXTENSIONS.includes(ext as (typeof OLD_KINDLE_DOWNLOAD_EXTENSIONS)[number]);
}
