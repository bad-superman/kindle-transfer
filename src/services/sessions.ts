import {
  FILE_TTL_MS,
  PAIRING_CODE_TTL_MS,
  PENDING_PAIRING_TTL_MS,
  SESSION_CLOSED,
  SESSION_EXPIRED,
  SESSION_PAIRED,
  SESSION_PENDING,
  SESSION_TTL_MS,
  SESSION_WAITING,
} from "../constants";
import { nowMs } from "../http";
import {
  expirePendingPairings,
  findPendingPairing,
} from "../repositories/pairing";
import {
  expireSession,
  findSessionByReceiverHash,
  findSessionBySenderHash,
  insertSession,
  pairingHashExists,
  refreshWaitingPairingCode,
  restoreWaitingSession,
} from "../repositories/sessions";
import type { PairingRequestRow, SessionRow } from "../repositories/types";
import { hmacSha256Hex, randomId, randomPairingCode, randomToken, sha256Hex } from "../security/crypto";

export interface CreatedReceiverSession {
  session: SessionRow;
  receiverToken: string;
  pairingCode: string;
}

export async function createReceiverSession(
  db: D1Database,
  pepper: string,
): Promise<CreatedReceiverSession> {
  const now = nowMs();
  const receiverToken = randomToken();
  const pairing = await allocatePairingCode(db, pepper, now);
  const session: SessionRow = {
    id: randomId(),
    receiver_token_hash: await sha256Hex(receiverToken),
    sender_token_hash: null,
    pairing_code: pairing.code,
    pairing_code_hash: pairing.hash,
    pairing_expires_at: now + PAIRING_CODE_TTL_MS,
    status: SESSION_WAITING,
    created_at: now,
    paired_at: null,
    expires_at: now + SESSION_TTL_MS,
  };
  await insertSession(db, session);
  return { session, receiverToken, pairingCode: pairing.code };
}

export async function loadReceiverSession(
  db: D1Database,
  pepper: string,
  receiverToken: string | null,
): Promise<{ session: SessionRow; pairingCode: string | null; pending: PairingRequestRow | null } | null> {
  if (!receiverToken) {
    return null;
  }
  const session = await findSessionByReceiverHash(db, await sha256Hex(receiverToken));
  if (!session) {
    return null;
  }
  const refreshed = await refreshSessionState(db, pepper, session);
  if (!refreshed) {
    return null;
  }
  const pending = refreshed.status === SESSION_PENDING ? await findPendingPairing(db, refreshed.id) : null;
  return {
    session: refreshed,
    pairingCode: refreshed.status === SESSION_WAITING ? refreshed.pairing_code : null,
    pending,
  };
}

export async function loadSenderSession(
  db: D1Database,
  pepper: string,
  senderToken: string | null,
): Promise<SessionRow | null> {
  if (!senderToken) {
    return null;
  }
  const session = await findSessionBySenderHash(db, await sha256Hex(senderToken));
  if (!session) {
    return null;
  }
  return refreshSessionState(db, pepper, session);
}

export async function refreshSessionState(
  db: D1Database,
  pepper: string,
  session: SessionRow,
): Promise<SessionRow | null> {
  const now = nowMs();
  if (session.status === SESSION_CLOSED || session.status === SESSION_EXPIRED) {
    return session;
  }
  if (session.expires_at <= now) {
    await expireSession(db, session.id);
    return {
      ...session,
      status: SESSION_EXPIRED,
      pairing_code: null,
      pairing_code_hash: null,
      pairing_expires_at: null,
    };
  }
  if (session.status === SESSION_PENDING) {
    const expiredCount = await expirePendingPairings(db, session.id, now);
    if (expiredCount > 0) {
      const pairing = await allocatePairingCode(db, pepper, now);
      await restoreWaitingSession(db, session.id, pairing.code, pairing.hash, now + PAIRING_CODE_TTL_MS, now);
      return {
        ...session,
        status: SESSION_WAITING,
        sender_token_hash: null,
        pairing_code: pairing.code,
        pairing_code_hash: pairing.hash,
        pairing_expires_at: now + PAIRING_CODE_TTL_MS,
      };
    }
  }
  if (
    session.status === SESSION_WAITING &&
    (session.pairing_expires_at === null || session.pairing_expires_at <= now)
  ) {
    const pairing = await allocatePairingCode(db, pepper, now);
    await refreshWaitingPairingCode(
      db,
      session.id,
      pairing.code,
      pairing.hash,
      now + PAIRING_CODE_TTL_MS,
      now,
    );
    return {
      ...session,
      pairing_code: pairing.code,
      pairing_code_hash: pairing.hash,
      pairing_expires_at: now + PAIRING_CODE_TTL_MS,
    };
  }
  return session;
}

export async function allocatePairingCode(
  db: D1Database,
  pepper: string,
  now: number,
): Promise<{ code: string; hash: string }> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = randomPairingCode();
    const hash = await hmacSha256Hex(pepper, code);
    if (!(await pairingHashExists(db, hash))) {
      return { code, hash };
    }
  }
  throw new Error(`Unable to allocate pairing code at ${now}`);
}

export function isActiveSession(session: SessionRow): boolean {
  return (
    session.status === SESSION_WAITING ||
    session.status === SESSION_PENDING ||
    session.status === SESSION_PAIRED
  );
}

export function fileExpiry(now: number): number {
  return now + FILE_TTL_MS;
}

export { PENDING_PAIRING_TTL_MS };
