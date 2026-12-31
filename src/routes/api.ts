import { Hono } from "hono";
import { SENDER_COOKIE, SESSION_PAIRED, SESSION_PENDING } from "../constants";
import { clientIp, isoTime, jsonError, nowMs } from "../http";
import { closeSession } from "../repositories/sessions";
import { findPendingPairing } from "../repositories/pairing";
import { clearSenderCookie, readCookie, senderCookie } from "../security/cookies";
import { isSameOriginMutation } from "../security/origin";
import { cancelPendingPairing, requestPairing, senderPairStatus } from "../services/pairing";
import {
  createPendingFile,
  deleteSenderFile,
  listSenderFiles,
  uploadFileContent,
} from "../services/files";
import { closeAndCleanupSession } from "../services/cleanup";
import { loadSenderSession } from "../services/sessions";
import { CloudTransferProvider } from "../storage/cloud-transfer-provider";
import type { SessionRow } from "../repositories/types";

export const apiRoutes = new Hono<{ Bindings: Env }>();

apiRoutes.post("/api/pair", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return jsonError("This request was blocked.", 403, "blocked_origin");
  }
  const body = await c.req.json<{ code?: string; sender_name?: string }>().catch(() => null);
  if (!body?.code) {
    return jsonError("Enter the 8-digit pairing code.", 400, "code_format");
  }
  const result = await requestPairing(
    c.env.DB,
    c.env.TOKEN_PEPPER,
    body.code.trim(),
    (body.sender_name ?? "Sender").trim(),
    clientIp(c.req.raw),
  );
  if (!result.ok) {
    return jsonError(result.error, result.status, result.code);
  }
  return new Response(
    JSON.stringify({
      status: result.status,
      server_time: isoTime(nowMs()),
      session_expires_at: isoTime(result.sessionExpiresAt),
      pending_expires_at: isoTime(result.pendingExpiresAt),
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": senderCookie(result.senderToken, c.req.url),
      },
    },
  );
});

apiRoutes.get("/api/pair/status", async (c) => {
  const session = await loadSenderSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, SENDER_COOKIE));
  return c.json(await pairStatusPayload(c.env.DB, session));
});

apiRoutes.post("/api/pair/cancel", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return jsonError("This request was blocked.", 403, "blocked_origin");
  }
  const session = await loadSenderSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, SENDER_COOKIE));
  if (!session) {
    return c.json({ status: "NONE" });
  }
  const canceled = await cancelPendingPairing(c.env.DB, c.env.TOKEN_PEPPER, session);
  if (!canceled.ok) {
    return jsonError(canceled.error, canceled.status, canceled.code);
  }
  return new Response(JSON.stringify({ status: "NONE" }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": clearSenderCookie(c.req.url),
    },
  });
});

apiRoutes.post("/api/files", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return jsonError("This request was blocked.", 403, "blocked_origin");
  }
  const session = await requirePairedSender(c);
  if (session instanceof Response) {
    return session;
  }
  const body = await c.req.json<{ filename?: string; file_size?: number; mime_type?: string }>().catch(() => null);
  if (!body?.filename || typeof body.file_size !== "number") {
    return jsonError("filename and file_size are required.", 400, "bad_request");
  }
  const created = await createPendingFile(
    c.env.DB,
    session,
    body.filename,
    body.file_size,
    body.mime_type ?? null,
  );
  if (!created.ok) {
    return jsonError(created.error, created.status, created.code);
  }
  return c.json({
    file_id: created.file.id,
    status: created.file.status,
    upload_url: `/api/files/${created.file.id}/content`,
  });
});

apiRoutes.put("/api/files/:id/content", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return jsonError("This request was blocked.", 403, "blocked_origin");
  }
  const session = await requirePairedSender(c);
  if (session instanceof Response) {
    return session;
  }
  const lengthHeader = c.req.header("Content-Length");
  const contentLength = lengthHeader ? Number(lengthHeader) : null;
  const uploaded = await uploadFileContent(
    c.env.DB,
    new CloudTransferProvider(c.env.BOOKS),
    session,
    c.req.param("id"),
    c.req.raw.body,
    Number.isFinite(contentLength) ? contentLength : null,
  );
  if (!uploaded.ok) {
    return jsonError(uploaded.error, uploaded.status, uploaded.code);
  }
  return c.json({ status: "READY" });
});

apiRoutes.get("/api/files", async (c) => {
  const session = await loadSenderSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, SENDER_COOKIE));
  if (!session) {
    return jsonError("Sender session required.", 401, "session_required");
  }
  const files = await listSenderFiles(c.env.DB, session);
  return c.json({
    files: files.map((file) => ({
      id: file.id,
      filename: file.filename,
      file_size: file.file_size,
      status: file.status,
      created_at: isoTime(file.created_at),
      expires_at: isoTime(file.expires_at),
    })),
  });
});

apiRoutes.delete("/api/files/:id", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return jsonError("This request was blocked.", 403, "blocked_origin");
  }
  const session = await requirePairedSender(c);
  if (session instanceof Response) {
    return session;
  }
  const deleted = await deleteSenderFile(
    c.env.DB,
    new CloudTransferProvider(c.env.BOOKS),
    session,
    c.req.param("id"),
  );
  if (!deleted.ok) {
    return jsonError(deleted.error, deleted.status, deleted.code);
  }
  return c.json({ status: "DELETED" });
});

apiRoutes.post("/api/session/close", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return jsonError("This request was blocked.", 403, "blocked_origin");
  }
  const session = await loadSenderSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, SENDER_COOKIE));
  if (session) {
    await closeSession(c.env.DB, session.id);
    await closeAndCleanupSession(c.env, new CloudTransferProvider(c.env.BOOKS), session.id);
  }
  return new Response(JSON.stringify({ status: "CLOSED" }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": clearSenderCookie(c.req.url),
    },
  });
});

async function requirePairedSender(c: { env: Env; req: { raw: Request; url: string } }) {
  const session = await loadSenderSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, SENDER_COOKIE));
  if (!session) {
    return jsonError("Sender session required.", 401, "session_required");
  }
  if (session.status !== SESSION_PAIRED) {
    return jsonError("Wait until the Kindle approves this connection.", 403, "not_paired");
  }
  return session;
}

async function pairStatusPayload(db: D1Database, session: SessionRow | null) {
  const serverTime = isoTime(nowMs());
  if (!session) {
    return {
      status: "NONE",
      server_time: serverTime,
      session_expires_at: null,
      pending_expires_at: null,
    };
  }
  const pending =
    session.status === SESSION_PENDING ? await findPendingPairing(db, session.id) : null;
  return {
    status: senderPairStatus(session),
    server_time: serverTime,
    session_expires_at: isoTime(session.expires_at),
    pending_expires_at: pending ? isoTime(pending.expires_at) : null,
  };
}
