import { PAIR_FAILURE_WINDOW_MS } from "../constants";
import { nowMs } from "../http";
import { deleteOldPairFailures, recordEvent } from "../repositories/events";
import {
  deleteFileRow,
  listExpiredFiles,
  listFilesForSessionCleanup,
  markFileExpired,
} from "../repositories/files";
import {
  deleteSessionGraph,
  expireSession,
  listClosedOrExpiredSessions,
  listExpiredSessions,
} from "../repositories/sessions";
import type { TransferProvider } from "../storage/transfer-provider";

export async function cleanupExpired(env: Env, provider: TransferProvider): Promise<void> {
  const now = nowMs();
  const expiredFiles = await listExpiredFiles(env.DB, now);
  for (const file of expiredFiles) {
    await removeStoredFile(env, provider, file.id, file.object_key, file.session_id);
  }

  const expiredSessions = await listExpiredSessions(env.DB, now);
  for (const session of expiredSessions) {
    await expireSession(env.DB, session.id);
    await recordEvent(env.DB, "SESSION_EXPIRED", session.id, {});
  }

  const staleSessions = await listClosedOrExpiredSessions(env.DB);
  for (const session of staleSessions) {
    const files = await listFilesForSessionCleanup(env.DB, session.id);
    let remaining = false;
    for (const file of files) {
      const removed = await removeStoredFile(env, provider, file.id, file.object_key, session.id);
      if (!removed) {
        remaining = true;
      }
    }
    if (!remaining) {
      await deleteSessionGraph(env.DB, session.id);
    }
  }

  await deleteOldPairFailures(env.DB, now - PAIR_FAILURE_WINDOW_MS * 12);
}

export async function closeAndCleanupSession(
  env: Env,
  provider: TransferProvider,
  sessionId: string,
): Promise<void> {
  const files = await listFilesForSessionCleanup(env.DB, sessionId);
  for (const file of files) {
    await removeStoredFile(env, provider, file.id, file.object_key, sessionId);
  }
}

async function removeStoredFile(
  env: Env,
  provider: TransferProvider,
  fileId: string,
  objectKey: string,
  sessionId: string,
): Promise<boolean> {
  try {
    await provider.delete(objectKey);
    await markFileExpired(env.DB, fileId);
    await deleteFileRow(env.DB, fileId);
    return true;
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "cleanup failed to delete object",
        session_id: sessionId,
        file_id: fileId,
      }),
    );
    return false;
  }
}
