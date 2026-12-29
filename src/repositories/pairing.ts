import type { PairingRequestRow } from "./types";

export async function insertPairingRequest(db: D1Database, request: PairingRequestRow): Promise<void> {
  await db
    .prepare(
      `INSERT INTO pairing_requests (id, session_id, sender_name, status, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      request.id,
      request.session_id,
      request.sender_name,
      request.status,
      request.created_at,
      request.expires_at,
    )
    .run();
}

export async function findPendingPairing(
  db: D1Database,
  sessionId: string,
): Promise<PairingRequestRow | null> {
  return db
    .prepare(
      `SELECT * FROM pairing_requests
       WHERE session_id = ? AND status = 'PENDING'
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(sessionId)
    .first<PairingRequestRow>();
}

export async function approvePairingRequest(
  db: D1Database,
  requestId: string,
  sessionId: string,
  now: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE pairing_requests
       SET status = 'APPROVED'
       WHERE id = ? AND session_id = ? AND status = 'PENDING' AND expires_at > ?`,
    )
    .bind(requestId, sessionId, now)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function rejectPairingRequest(
  db: D1Database,
  requestId: string,
  sessionId: string,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE pairing_requests
       SET status = 'REJECTED'
       WHERE id = ? AND session_id = ? AND status = 'PENDING'`,
    )
    .bind(requestId, sessionId)
    .run();
  return (result.meta.changes ?? 0) === 1;
}

export async function expirePendingPairings(db: D1Database, sessionId: string, now: number): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE pairing_requests
       SET status = 'REJECTED'
       WHERE session_id = ? AND status = 'PENDING' AND expires_at <= ?`,
    )
    .bind(sessionId, now)
    .run();
  return result.meta.changes ?? 0;
}
