import {
  PAIR_FAILURE_LIMIT,
  PAIR_FAILURE_WINDOW_MS,
  PAIR_PENDING,
  PENDING_PAIRING_TTL_MS,
  SESSION_PAIRED,
  SESSION_PENDING,
  SESSION_WAITING,
} from "../constants";
import { nowMs } from "../http";
import { countRecentPairFailures, recordEvent, recordPairFailure } from "../repositories/events";
import {
  approvePairingRequest,
  findPendingPairing,
  insertPairingRequest,
  rejectPairingRequest,
} from "../repositories/pairing";
import {
  claimPairingCode,
  findWaitingSessionByPairingHash,
  markSessionPaired,
  restoreWaitingSession,
} from "../repositories/sessions";
import type { SessionRow } from "../repositories/types";
import { hmacSha256Hex, randomId, randomToken, sha256Hex } from "../security/crypto";
import { allocatePairingCode, refreshSessionState } from "./sessions";
import { PAIRING_CODE_TTL_MS } from "../constants";

export type PairResult =
  | {
      ok: true;
      senderToken: string;
      status: string;
      sessionExpiresAt: number;
      pendingExpiresAt: number;
    }
  | { ok: false; status: number; error: string; code: string };

export async function requestPairing(
  db: D1Database,
  pepper: string,
  code: string,
  senderName: string,
  ip: string,
): Promise<PairResult> {
  const now = nowMs();
  const ipHash = await hmacSha256Hex(pepper, `ip:${ip}`);
  const failures = await countRecentPairFailures(db, ipHash, now - PAIR_FAILURE_WINDOW_MS);
  if (failures >= PAIR_FAILURE_LIMIT) {
    await recordEvent(db, "UNAUTHORIZED_ACCESS", null, { reason: "pair_rate_limited" });
    return { ok: false, status: 429, error: "Too many pairing attempts. Try again later.", code: "pair_rate_limited" };
  }

  if (!/^\d{8}$/.test(code)) {
    await recordPairFailure(db, ipHash, now);
    await recordEvent(db, "UNAUTHORIZED_ACCESS", null, { reason: "invalid_pairing_code_format" });
    return { ok: false, status: 400, error: "Enter the 8-digit pairing code.", code: "code_format" };
  }

  const pairingHash = await hmacSha256Hex(pepper, code);
  const session = await findWaitingSessionByPairingHash(db, pairingHash, now);
  if (!session) {
    await recordPairFailure(db, ipHash, now);
    await recordEvent(db, "UNAUTHORIZED_ACCESS", null, { reason: "pairing_code_rejected" });
    return { ok: false, status: 404, error: "Pairing code is invalid or expired.", code: "code_invalid" };
  }

  const senderToken = randomToken();
  const senderHash = await sha256Hex(senderToken);
  const claimed = await claimPairingCode(db, session.id, pairingHash, senderHash, now);
  if (!claimed) {
    await recordPairFailure(db, ipHash, now);
    await recordEvent(db, "UNAUTHORIZED_ACCESS", session.id, { reason: "pairing_code_race" });
    return { ok: false, status: 409, error: "Pairing code is no longer available.", code: "code_taken" };
  }

  const pendingExpiresAt = now + PENDING_PAIRING_TTL_MS;
  await insertPairingRequest(db, {
    id: randomId(),
    session_id: session.id,
    sender_name: senderName.slice(0, 80) || "Sender",
    status: PAIR_PENDING,
    created_at: now,
    expires_at: pendingExpiresAt,
  });
  await recordEvent(db, "PAIR_REQUESTED", session.id, { sender_name: senderName.slice(0, 80) });
  return {
    ok: true,
    senderToken,
    status: SESSION_PENDING,
    sessionExpiresAt: session.expires_at,
    pendingExpiresAt,
  };
}

export async function approvePairing(
  db: D1Database,
  pepper: string,
  session: SessionRow,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await refreshSessionState(db, pepper, session);
  if (!current || current.status !== SESSION_PENDING) {
    return { ok: false, error: "There is no pending connection request." };
  }
  const pending = await findPendingPairing(db, current.id);
  if (!pending) {
    return { ok: false, error: "There is no pending connection request." };
  }
  const now = nowMs();
  const approved = await approvePairingRequest(db, pending.id, current.id, now);
  if (!approved) {
    return { ok: false, error: "The connection request expired." };
  }
  const paired = await markSessionPaired(db, current.id, now);
  if (!paired) {
    return { ok: false, error: "The session could not be paired." };
  }
  await recordEvent(db, "PAIR_APPROVED", current.id, {});
  return { ok: true };
}

export async function rejectPairing(
  db: D1Database,
  pepper: string,
  session: SessionRow,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await refreshSessionState(db, pepper, session);
  if (!current || current.status !== SESSION_PENDING) {
    return { ok: false, error: "There is no pending connection request." };
  }
  const pending = await findPendingPairing(db, current.id);
  if (!pending) {
    return { ok: false, error: "There is no pending connection request." };
  }
  const rejected = await rejectPairingRequest(db, pending.id, current.id);
  if (!rejected) {
    return { ok: false, error: "The connection request could not be rejected." };
  }
  const now = nowMs();
  const pairing = await allocatePairingCode(db, pepper, now);
  await restoreWaitingSession(db, current.id, pairing.code, pairing.hash, now + PAIRING_CODE_TTL_MS, now);
  await recordEvent(db, "PAIR_REJECTED", current.id, {});
  return { ok: true };
}

export async function cancelPendingPairing(
  db: D1Database,
  pepper: string,
  session: SessionRow,
): Promise<{ ok: true } | { ok: false; status: number; error: string; code: string }> {
  const current = await refreshSessionState(db, pepper, session);
  if (!current || current.status !== SESSION_PENDING) {
    return {
      ok: false,
      status: 409,
      error: "There is no pending connection request.",
      code: "not_pending",
    };
  }
  const pending = await findPendingPairing(db, current.id);
  if (!pending) {
    return {
      ok: false,
      status: 409,
      error: "There is no pending connection request.",
      code: "not_pending",
    };
  }
  const rejected = await rejectPairingRequest(db, pending.id, current.id);
  if (!rejected) {
    return {
      ok: false,
      status: 409,
      error: "There is no pending connection request.",
      code: "not_pending",
    };
  }
  const now = nowMs();
  const pairing = await allocatePairingCode(db, pepper, now);
  await restoreWaitingSession(db, current.id, pairing.code, pairing.hash, now + PAIRING_CODE_TTL_MS, now);
  await recordEvent(db, "PAIR_CANCELED", current.id, {});
  return { ok: true };
}

export function senderPairStatus(session: SessionRow | null): string {
  if (!session) {
    return "NONE";
  }
  if (session.status === SESSION_PAIRED) {
    return SESSION_PAIRED;
  }
  if (session.status === SESSION_PENDING) {
    return SESSION_PENDING;
  }
  if (session.status === SESSION_WAITING) {
    return SESSION_WAITING;
  }
  return session.status;
}
