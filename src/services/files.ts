import {
  FILE_PENDING,
  FILE_READY,
  MAX_FILE_BYTES,
  MAX_FILES_PER_SESSION,
  MAX_SESSION_BYTES,
  SESSION_PAIRED,
} from "../constants";
import { nowMs } from "../http";
import { recordEvent } from "../repositories/events";
import {
  findFileById,
  insertFile,
  listReadyFiles,
  listSessionFiles,
  markFileDeleted,
  markFileFailed,
  markFileReady,
  sessionFileStats,
} from "../repositories/files";
import type { FileRow, SessionRow } from "../repositories/types";
import { fileExtension, sanitizeFilename } from "../security/filenames";
import { randomId } from "../security/crypto";
import type { TransferProvider } from "../storage/transfer-provider";
import { fileExpiry } from "./sessions";

export async function createPendingFile(
  db: D1Database,
  session: SessionRow,
  filename: string,
  fileSize: number,
  mimeType: string | null,
): Promise<{ ok: true; file: FileRow } | { ok: false; status: number; error: string; code: string }> {
  if (session.status !== SESSION_PAIRED) {
    return { ok: false, status: 403, error: "Wait until the Kindle approves this connection.", code: "not_paired" };
  }
  const safeName = sanitizeFilename(filename);
  if (!safeName) {
    return { ok: false, status: 400, error: "This file type is not allowed.", code: "file_type_not_allowed" };
  }
  if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
    return { ok: false, status: 400, error: "Each file must be between 1 byte and 50 MB.", code: "file_empty" };
  }
  if (fileSize > MAX_FILE_BYTES) {
    return { ok: false, status: 400, error: "Each file must be between 1 byte and 50 MB.", code: "file_too_large" };
  }
  const stats = await sessionFileStats(db, session.id);
  if (stats.count >= MAX_FILES_PER_SESSION) {
    return { ok: false, status: 400, error: "This session already has 10 files.", code: "too_many_files" };
  }
  if (stats.totalBytes + fileSize > MAX_SESSION_BYTES) {
    return { ok: false, status: 400, error: "This session already reached the 200 MB limit.", code: "session_quota_exceeded" };
  }

  const now = nowMs();
  const fileId = randomId();
  const file: FileRow = {
    id: fileId,
    session_id: session.id,
    object_key: `books/${session.id}/${fileId}.bin`,
    filename: safeName,
    file_size: fileSize,
    mime_type: mimeType,
    status: FILE_PENDING,
    created_at: now,
    expires_at: fileExpiry(now),
  };
  await insertFile(db, file);
  return { ok: true, file };
}

export async function uploadFileContent(
  db: D1Database,
  provider: TransferProvider,
  session: SessionRow,
  fileId: string,
  body: ReadableStream | null,
  contentLength: number | null,
): Promise<{ ok: true } | { ok: false; status: number; error: string; code: string }> {
  if (session.status !== SESSION_PAIRED) {
    return { ok: false, status: 403, error: "This sender cannot upload to that session.", code: "not_paired" };
  }
  const file = await findFileById(db, fileId);
  if (!file || file.session_id !== session.id || file.status !== FILE_PENDING) {
    await recordEvent(db, "UNAUTHORIZED_ACCESS", session.id, { reason: "upload_file_mismatch" });
    return { ok: false, status: 404, error: "File upload is not available.", code: "upload_not_available" };
  }
  if (contentLength === null || contentLength !== file.file_size) {
    await markFileFailed(db, file.id, session.id);
    return { ok: false, status: 400, error: "Upload size does not match the declared file size.", code: "size_mismatch" };
  }
  try {
    await provider.put(file.object_key, body, file.file_size);
  } catch (error) {
    await markFileFailed(db, file.id, session.id);
    console.error(JSON.stringify({ message: "r2 upload failed", file_id: file.id }));
    return { ok: false, status: 500, error: "The file could not be stored.", code: "store_failed" };
  }
  const ready = await markFileReady(db, file.id, session.id);
  if (!ready) {
    return { ok: false, status: 409, error: "The file could not be marked ready.", code: "state_conflict" };
  }
  await recordEvent(db, "UPLOAD_COMPLETED", session.id, {
    file_id: file.id,
    extension: fileExtension(file.filename),
    file_size: file.file_size,
  });
  return { ok: true };
}

export async function listSenderFiles(db: D1Database, session: SessionRow): Promise<FileRow[]> {
  return listSessionFiles(db, session.id);
}

export async function listReceiverFiles(db: D1Database, session: SessionRow): Promise<FileRow[]> {
  return listReadyFiles(db, session.id, nowMs());
}

export async function deleteSenderFile(
  db: D1Database,
  provider: TransferProvider,
  session: SessionRow,
  fileId: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string; code: string }> {
  const file = await findFileById(db, fileId);
  if (!file || file.session_id !== session.id) {
    await recordEvent(db, "UNAUTHORIZED_ACCESS", session.id, { reason: "delete_file_mismatch" });
    return { ok: false, status: 404, error: "File not found.", code: "file_not_found" };
  }
  await provider.delete(file.object_key);
  await markFileDeleted(db, file.id, session.id);
  return { ok: true };
}

export async function authorizeDownload(
  db: D1Database,
  session: SessionRow,
  fileId: string,
): Promise<FileRow | null> {
  const file = await findFileById(db, fileId);
  if (
    !file ||
    file.session_id !== session.id ||
    file.status !== FILE_READY ||
    file.expires_at <= nowMs() ||
    session.status !== SESSION_PAIRED
  ) {
    await recordEvent(db, "UNAUTHORIZED_ACCESS", session.id, { reason: "download_denied" });
    return null;
  }
  return file;
}
