import { Hono } from "hono";
import { SESSION_PAIRED, SESSION_PENDING } from "../constants";
import { redirect } from "../http";
import { closeSession } from "../repositories/sessions";
import { recordEvent } from "../repositories/events";
import {
  clearReceiverCookie,
  readCookie,
  receiverCookie,
} from "../security/cookies";
import { asciiDownloadName } from "../security/filenames";
import { isSameOriginMutation } from "../security/origin";
import { RECEIVER_COOKIE } from "../constants";
import { approvePairing, rejectPairing } from "../services/pairing";
import { authorizeDownload, listReceiverFiles } from "../services/files";
import { closeAndCleanupSession } from "../services/cleanup";
import { createReceiverSession, loadReceiverSession } from "../services/sessions";
import { CloudTransferProvider } from "../storage/cloud-transfer-provider";
import { renderReceiverError, renderReceiverPage } from "../views/receiver/pages";

export const receiverRoutes = new Hono<{ Bindings: Env }>();

receiverRoutes.get("/receiver", async (c) => {
  const loaded = await loadReceiverSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, RECEIVER_COOKIE));
  if (!loaded || loaded.session.status === "CLOSED" || loaded.session.status === "EXPIRED") {
    return html(renderReceiverPage({ session: null, pairingCode: null, pending: null, files: [] }));
  }
  const files = loaded.session.status === SESSION_PAIRED ? await listReceiverFiles(c.env.DB, loaded.session) : [];
  return html(
    renderReceiverPage({
      session: loaded.session,
      pairingCode: loaded.pairingCode,
      pending: loaded.pending,
      files,
    }),
  );
});

receiverRoutes.post("/receiver/create", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return html(renderReceiverError("This request was blocked."), 403);
  }
  const created = await createReceiverSession(c.env.DB, c.env.TOKEN_PEPPER);
  return redirect("/receiver", [receiverCookie(created.receiverToken, c.req.url)]);
});

receiverRoutes.post("/receiver/approve", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return html(renderReceiverError("This request was blocked."), 403);
  }
  const loaded = await loadReceiverSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, RECEIVER_COOKIE));
  if (!loaded || loaded.session.status !== SESSION_PENDING) {
    return html(renderReceiverError("There is no pending connection request."), 400);
  }
  const result = await approvePairing(c.env.DB, c.env.TOKEN_PEPPER, loaded.session);
  if (!result.ok) {
    return html(renderReceiverError(result.error), 400);
  }
  return redirect("/receiver");
});

receiverRoutes.post("/receiver/reject", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return html(renderReceiverError("This request was blocked."), 403);
  }
  const loaded = await loadReceiverSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, RECEIVER_COOKIE));
  if (!loaded || loaded.session.status !== SESSION_PENDING) {
    return html(renderReceiverError("There is no pending connection request."), 400);
  }
  const result = await rejectPairing(c.env.DB, c.env.TOKEN_PEPPER, loaded.session);
  if (!result.ok) {
    return html(renderReceiverError(result.error), 400);
  }
  return redirect("/receiver");
});

receiverRoutes.get("/receiver/download/:id", async (c) => {
  const loaded = await loadReceiverSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, RECEIVER_COOKIE));
  if (!loaded) {
    await recordEvent(c.env.DB, "UNAUTHORIZED_ACCESS", null, { reason: "download_missing_receiver" });
    return new Response("Not found", { status: 404 });
  }
  const file = await authorizeDownload(c.env.DB, loaded.session, c.req.param("id"));
  if (!file) {
    return new Response("Not found", { status: 404 });
  }
  const provider = new CloudTransferProvider(c.env.BOOKS);
  const object = await provider.get(file.object_key);
  if (!object || !object.body) {
    return new Response("Not found", { status: 404 });
  }
  await recordEvent(c.env.DB, "DOWNLOAD_COMPLETED", loaded.session.id, { file_id: file.id });
  return new Response(object.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(object.size),
      "Content-Disposition": `attachment; filename="${asciiDownloadName(file.filename)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

receiverRoutes.post("/receiver/close", async (c) => {
  if (!isSameOriginMutation(c.req.raw)) {
    return html(renderReceiverError("This request was blocked."), 403);
  }
  const loaded = await loadReceiverSession(c.env.DB, c.env.TOKEN_PEPPER, readCookie(c.req.raw, RECEIVER_COOKIE));
  if (loaded) {
    await closeSession(c.env.DB, loaded.session.id);
    await closeAndCleanupSession(c.env, new CloudTransferProvider(c.env.BOOKS), loaded.session.id);
  }
  return redirect("/receiver", [clearReceiverCookie(c.req.url)]);
});

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
