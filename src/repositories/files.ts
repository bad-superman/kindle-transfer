import type { FileRow } from "./types";

export async function insertFile(db: D1Database, file: FileRow): Promise<void> {
  await db
    .prepare(
      `INSERT INTO transfer_files (
        id, session_id, object_key, filename, file_size, mime_type, status, created_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      file.id,
      file.session_id,
      file.object_key,
      file.filename,
      file.file_size,
      file.mime_type,
      file.status,
      file.created_at,
      file.expires_at,
    )
    .run();
}

export async function findFileById(db: D1Database, id: string): Promise<FileRow | null> {
  return db.prepare("SELECT * FROM transfer_files WHERE id = ?").bind(id).first<FileRow>();
}

export async function listSessionFiles(db: D1Database, sessionId: string): Promise<FileRow[]> {
  const result = await db
    .prepare(
      `SELECT * FROM transfer_files
       WHERE session_id = ? AND status IN ('PENDING', 'READY')
       ORDER BY created_at ASC`,
    )
    .bind(sessionId)
    .all<FileRow>();
  return result.results ?? [];
}

export async function listReadyFiles(db: D1Database, sessionId: string, now: number): Promise<FileRow[]> {
  const result = await db
    .prepare(
      `SELECT * FROM transfer_files
       WHERE session_id = ? AND status = 'READY' AND expires_at > ?
       ORDER BY created_at ASC`,
    )
    .bind(sessionId, now)
    .all<FileRow>();
  return result.results ?? [];
}

export async function sessionFileStats(
  db: D1Database,
  sessionId: string,
): Promise<{ count: number; totalBytes: number }> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(file_size), 0) AS totalBytes
       FROM transfer_files
       WHERE session_id = ? AND status IN ('PENDING', 'READY')`,
    )
    .bind(sessionId)
    .first<{ count: number; totalBytes: number }>();
  return { count: row?.count ?? 0, totalBytes: row?.totalBytes ?? 0 };
}

export async function markFileReady(db: D1Database, fileId: string, sessionId: string): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE transfer_files SET status = 'READY'
       WHERE id = ? AND session_id = ? AND status = 'PENDING'`,
    )
    .bind(fileId, sessionId)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function markFileFailed(db: D1Database, fileId: string, sessionId: string): Promise<void> {
  await db
    .prepare(
      `UPDATE transfer_files SET status = 'FAILED'
       WHERE id = ? AND session_id = ? AND status = 'PENDING'`,
    )
    .bind(fileId, sessionId)
    .run();
}

export async function markFileDeleted(db: D1Database, fileId: string, sessionId: string): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE transfer_files SET status = 'DELETED'
       WHERE id = ? AND session_id = ? AND status IN ('PENDING', 'READY', 'FAILED')`,
    )
    .bind(fileId, sessionId)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function listExpiredFiles(db: D1Database, now: number): Promise<FileRow[]> {
  const result = await db
    .prepare(
      `SELECT * FROM transfer_files
       WHERE expires_at <= ? AND status IN ('PENDING', 'READY', 'FAILED')`,
    )
    .bind(now)
    .all<FileRow>();
  return result.results ?? [];
}

export async function listFilesForSessionCleanup(db: D1Database, sessionId: string): Promise<FileRow[]> {
  const result = await db
    .prepare(
      `SELECT * FROM transfer_files
       WHERE session_id = ? AND status IN ('PENDING', 'READY', 'FAILED', 'EXPIRED')`,
    )
    .bind(sessionId)
    .all<FileRow>();
  return result.results ?? [];
}

export async function markFileExpired(db: D1Database, fileId: string): Promise<void> {
  await db
    .prepare(`UPDATE transfer_files SET status = 'EXPIRED' WHERE id = ? AND status != 'DELETED'`)
    .bind(fileId)
    .run();
}

export async function deleteFileRow(db: D1Database, fileId: string): Promise<void> {
  await db.prepare("DELETE FROM transfer_files WHERE id = ?").bind(fileId).run();
}
