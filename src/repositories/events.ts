import { randomId } from "../security/crypto";

export async function recordEvent(
  db: D1Database,
  eventType: string,
  sessionId: string | null,
  metadata: Record<string, string | number | boolean> = {},
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO security_events (id, session_id, event_type, created_at, metadata)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(randomId(), sessionId, eventType, Date.now(), JSON.stringify(metadata))
    .run();
}

export async function recordPairFailure(db: D1Database, ipHash: string, now: number): Promise<void> {
  await db
    .prepare("INSERT INTO pairing_failures (id, ip_hash, created_at) VALUES (?, ?, ?)")
    .bind(randomId(), ipHash, now)
    .run();
}

export async function countRecentPairFailures(
  db: D1Database,
  ipHash: string,
  since: number,
): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS count FROM pairing_failures WHERE ip_hash = ? AND created_at > ?")
    .bind(ipHash, since)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export async function deleteOldPairFailures(db: D1Database, before: number): Promise<void> {
  await db.prepare("DELETE FROM pairing_failures WHERE created_at <= ?").bind(before).run();
}
