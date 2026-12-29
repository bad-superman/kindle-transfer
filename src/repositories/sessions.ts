import type { SessionRow } from "./types";

export async function insertSession(db: D1Database, session: SessionRow): Promise<void> {
  await db
    .prepare(
      `INSERT INTO transfer_sessions (
        id, receiver_token_hash, sender_token_hash, pairing_code, pairing_code_hash, pairing_expires_at,
        status, created_at, paired_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      session.id,
      session.receiver_token_hash,
      session.sender_token_hash,
      session.pairing_code,
      session.pairing_code_hash,
      session.pairing_expires_at,
      session.status,
      session.created_at,
      session.paired_at,
      session.expires_at,
    )
    .run();
}

export async function findSessionById(db: D1Database, id: string): Promise<SessionRow | null> {
  return db.prepare("SELECT * FROM transfer_sessions WHERE id = ?").bind(id).first<SessionRow>();
}

export async function findSessionByReceiverHash(
  db: D1Database,
  receiverTokenHash: string,
): Promise<SessionRow | null> {
  return db
    .prepare("SELECT * FROM transfer_sessions WHERE receiver_token_hash = ?")
    .bind(receiverTokenHash)
    .first<SessionRow>();
}

export async function findSessionBySenderHash(
  db: D1Database,
  senderTokenHash: string,
): Promise<SessionRow | null> {
  return db
    .prepare("SELECT * FROM transfer_sessions WHERE sender_token_hash = ?")
    .bind(senderTokenHash)
    .first<SessionRow>();
}

export async function findWaitingSessionByPairingHash(
  db: D1Database,
  pairingCodeHash: string,
  now: number,
): Promise<SessionRow | null> {
  return db
    .prepare(
      `SELECT * FROM transfer_sessions
       WHERE pairing_code_hash = ? AND status = 'WAITING' AND pairing_expires_at > ? AND expires_at > ?`,
    )
    .bind(pairingCodeHash, now, now)
    .first<SessionRow>();
}

export async function pairingHashExists(db: D1Database, pairingCodeHash: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT id FROM transfer_sessions WHERE pairing_code_hash = ?")
    .bind(pairingCodeHash)
    .first<{ id: string }>();
  return row !== null;
}

export async function claimPairingCode(
  db: D1Database,
  sessionId: string,
  pairingCodeHash: string,
  senderTokenHash: string,
  now: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE transfer_sessions
       SET status = 'PENDING', sender_token_hash = ?, pairing_code = NULL, pairing_code_hash = NULL, pairing_expires_at = NULL
       WHERE id = ? AND pairing_code_hash = ? AND status = 'WAITING'
         AND pairing_expires_at > ? AND expires_at > ? AND sender_token_hash IS NULL`,
    )
    .bind(senderTokenHash, sessionId, pairingCodeHash, now, now)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function markSessionPaired(db: D1Database, sessionId: string, now: number): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE transfer_sessions
       SET status = 'PAIRED', paired_at = ?
       WHERE id = ? AND status = 'PENDING' AND expires_at > ?`,
    )
    .bind(now, sessionId, now)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function restoreWaitingSession(
  db: D1Database,
  sessionId: string,
  pairingCode: string,
  pairingCodeHash: string,
  pairingExpiresAt: number,
  now: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE transfer_sessions
       SET status = 'WAITING', sender_token_hash = NULL, pairing_code = ?, pairing_code_hash = ?, pairing_expires_at = ?
       WHERE id = ? AND status = 'PENDING' AND expires_at > ?`,
    )
    .bind(pairingCode, pairingCodeHash, pairingExpiresAt, sessionId, now)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function refreshWaitingPairingCode(
  db: D1Database,
  sessionId: string,
  pairingCode: string,
  pairingCodeHash: string,
  pairingExpiresAt: number,
  now: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE transfer_sessions
       SET pairing_code = ?, pairing_code_hash = ?, pairing_expires_at = ?
       WHERE id = ? AND status = 'WAITING' AND expires_at > ?`,
    )
    .bind(pairingCode, pairingCodeHash, pairingExpiresAt, sessionId, now)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function closeSession(db: D1Database, sessionId: string): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE transfer_sessions
       SET status = 'CLOSED', pairing_code = NULL, pairing_code_hash = NULL, pairing_expires_at = NULL
       WHERE id = ? AND status IN ('WAITING', 'PENDING', 'PAIRED')`,
    )
    .bind(sessionId)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function expireSession(db: D1Database, sessionId: string): Promise<void> {
  await db
    .prepare(
      `UPDATE transfer_sessions
       SET status = 'EXPIRED', pairing_code = NULL, pairing_code_hash = NULL, pairing_expires_at = NULL
       WHERE id = ? AND status IN ('WAITING', 'PENDING', 'PAIRED')`,
    )
    .bind(sessionId)
    .run();
}

export async function listExpiredSessions(db: D1Database, now: number): Promise<SessionRow[]> {
  const result = await db
    .prepare(
      `SELECT * FROM transfer_sessions
       WHERE expires_at <= ? AND status IN ('WAITING', 'PENDING', 'PAIRED')`,
    )
    .bind(now)
    .all<SessionRow>();
  return result.results ?? [];
}

export async function listClosedOrExpiredSessions(db: D1Database): Promise<SessionRow[]> {
  const result = await db
    .prepare(`SELECT * FROM transfer_sessions WHERE status IN ('CLOSED', 'EXPIRED')`)
    .all<SessionRow>();
  return result.results ?? [];
}

export async function deleteSessionGraph(db: D1Database, sessionId: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM transfer_files WHERE session_id = ?").bind(sessionId),
    db.prepare("DELETE FROM pairing_requests WHERE session_id = ?").bind(sessionId),
    db.prepare("DELETE FROM security_events WHERE session_id = ?").bind(sessionId),
    db.prepare("DELETE FROM transfer_sessions WHERE id = ?").bind(sessionId),
  ]);
}
