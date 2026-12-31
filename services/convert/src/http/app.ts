import { createReadStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import type { ConvertConfig } from "../config.js";
import { INPUTS, TARGETS, mimeFor } from "../convert/formats.js";
import { validateSource } from "../convert/validate.js";
import { Cleaner } from "../jobs/cleaner.js";
import { Scheduler, writeSource } from "../jobs/scheduler.js";
import type { JobRow, JobStore } from "../jobs/store.js";
import { contentDisposition, extensionOf, sanitizeFilename } from "../security/filename.js";
import { hmacSha256Hex, randomId, randomToken, safeEqualHex, sha256Hex } from "../security/tokens.js";
import { RateLimiter } from "./ratelimit.js";

export interface ConvertRuntime {
  config: ConvertConfig;
  store: JobStore;
  scheduler: Scheduler;
  cleaner: Cleaner;
  limiter: RateLimiter;
  diskBytes: () => Promise<number>;
}

function jsonError(code: string, message: string, status: number, extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ error_code: code, message, ...extra }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function clientIp(config: ConvertConfig, request: Request): string {
  if (config.clientIpSource === "cf-connecting-ip") {
    return request.headers.get("cf-connecting-ip") || "127.0.0.1";
  }
  return "127.0.0.1";
}

function bearer(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match?.[1] ?? null;
}

function authorize(store: JobStore, id: string, token: string | null): JobRow | Response {
  if (!token) return jsonError("unauthorized", "Missing job token", 401);
  const job = store.get(id);
  if (!job) return jsonError("job_not_found", "Job not found", 404);
  if (!safeEqualHex(job.token_hash, sha256Hex(token))) return jsonError("unauthorized", "Invalid job token", 401);
  return job;
}

export function createApp(runtime: ConvertRuntime): Hono {
  const app = new Hono();
  const { config, store, scheduler, limiter } = runtime;

  app.use("*", async (c, next) => {
    const origin = c.req.header("origin");
    if (origin && !config.allowedOrigins.includes(origin)) {
      return jsonError("origin_not_allowed", "Origin is not allowed", 403);
    }
    const ipHash = hmacSha256Hex(config.ipHashSalt, clientIp(config, c.req.raw));
    if (!limiter.allowRequest(ipHash, config.requestsPerIpPerMinute)) {
      return jsonError("rate_limited", "Too many requests", 429, { retry_after_seconds: 60 });
    }
    await next();
    c.header("x-content-type-options", "nosniff");
    if (c.req.path !== "/v1/capabilities" && !c.req.path.endsWith("/result")) {
      c.header("cache-control", "no-store");
    }
    if (origin) {
      c.header("access-control-allow-origin", origin);
      c.header("vary", "Origin");
    }
  });

  app.options("*", (c) => {
    const origin = c.req.header("origin");
    if (origin && config.allowedOrigins.includes(origin)) {
      c.header("access-control-allow-origin", origin);
      c.header("access-control-allow-headers", "Authorization, Content-Type");
      c.header("access-control-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
      c.header("access-control-max-age", "600");
    }
    return c.body(null, 204);
  });

  app.get("/v1/health", async (c) => {
    const queue = store.queueLength();
    const converting = store.convertingCount();
    const disk = await runtime.diskBytes();
    let accepting = config.accepting;
    let reason: string | undefined;
    if (!config.accepting) reason = "paused";
    else if (queue >= config.maxQueue) {
      accepting = false;
      reason = "queue_full";
    } else if (disk >= config.maxDiskBytes) {
      accepting = false;
      reason = "disk_full";
    }
    return c.json({
      ok: true,
      accepting,
      ...(reason ? { reason } : {}),
      queue_length: queue,
      converting,
      version: "1.0.0",
    });
  });

  app.get("/v1/capabilities", (c) => {
    c.header("cache-control", "public, max-age=300");
    return c.json({
      inputs: [...INPUTS],
      targets: [...TARGETS],
      max_source_bytes: config.maxSourceBytes,
      max_output_bytes: config.maxOutputBytes,
      result_ttl_seconds: config.resultTtlSeconds,
      upload_ttl_seconds: config.uploadTtlSeconds,
    });
  });

  app.post("/v1/jobs", async (c) => {
    const ipHash = hmacSha256Hex(config.ipHashSalt, clientIp(config, c.req.raw));
    let body: { filename?: unknown; size?: unknown; target?: unknown };
    try {
      body = await c.req.json();
    } catch {
      return jsonError("invalid_request", "Body must be JSON", 400);
    }
    if (typeof body.filename !== "string" || typeof body.size !== "number" || typeof body.target !== "string") {
      return jsonError("invalid_request", "filename, size and target are required", 400);
    }
    if (!Number.isInteger(body.size) || body.size <= 0) {
      return jsonError("invalid_request", "size must be a positive integer", 400);
    }
    const filename = sanitizeFilename(body.filename);
    if (!filename) return jsonError("invalid_request", "filename is invalid", 400);
    const ext = extensionOf(filename);
    if (!INPUTS.includes(ext as (typeof INPUTS)[number]) || !TARGETS.includes(body.target as (typeof TARGETS)[number])) {
      return jsonError("unsupported_format", "Format is not supported", 400);
    }
    if (ext === body.target) return jsonError("same_format", "Source and target are the same", 400);
    if (body.size > config.maxSourceBytes) return jsonError("too_large", "File is too large", 413);
    if (!config.accepting) return jsonError("paused", "Service is paused", 503);
    if (store.queueLength() >= config.maxQueue) return jsonError("queue_full", "Queue is full", 503);
    if ((await runtime.diskBytes()) >= config.maxDiskBytes) return jsonError("disk_full", "Disk is full", 503);
    if (
      store.countCreatedSince(ipHash, Date.now() - 3_600_000) >= config.jobsPerIpPerHour ||
      store.countActive(ipHash) >= config.activeJobsPerIp
    ) {
      return jsonError("rate_limited", "Too many jobs", 429, { retry_after_seconds: 3600 });
    }

    const id = randomId("j_", 22);
    const token = randomToken();
    const now = Date.now();
    const expires = new Date(now + config.uploadTtlSeconds * 1000).toISOString();
    store.insert({
      id,
      token_hash: sha256Hex(token),
      ip_hash: ipHash,
      status: "WAITING_UPLOAD",
      source_name: filename,
      source_ext: ext,
      source_size: body.size,
      target: body.target,
      output_name: null,
      output_size: null,
      error_code: null,
      attempts: 0,
      created_at: now,
      uploaded_at: null,
      started_at: null,
      finished_at: null,
      expires_at: now + config.uploadTtlSeconds * 1000,
      dl_token_hash: null,
      dl_expires_at: null,
    });
    return c.json(
      {
        job_id: id,
        job_token: token,
        status: "WAITING_UPLOAD",
        upload: {
          method: "PUT",
          url: `${config.publicBaseUrl}/v1/jobs/${id}/source`,
          expires_at: expires,
        },
      },
      201,
    );
  });

  app.put("/v1/jobs/:id/source", async (c) => {
    const jobOrError = authorize(store, c.req.param("id"), bearer(c.req.raw));
    if (jobOrError instanceof Response) return jobOrError;
    const job = jobOrError;
    if (job.status !== "WAITING_UPLOAD") return jsonError("invalid_state", "Job is not waiting for upload", 409);

    const ipHash = job.ip_hash;
    const chunks: Buffer[] = [];
    let received = 0;
    const body = c.req.raw.body;
    if (!body) return jsonError("size_mismatch", "Empty body", 400);
    const reader = body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > job.source_size || received > config.maxSourceBytes) {
          await reader.cancel();
          return jsonError(received > config.maxSourceBytes ? "too_large" : "size_mismatch", "Upload size mismatch", received > config.maxSourceBytes ? 413 : 400);
        }
        chunks.push(Buffer.from(value));
      }
    } catch {
      return jsonError("size_mismatch", "Upload interrupted", 400);
    }
    if (received !== job.source_size) return jsonError("size_mismatch", "Upload size mismatch", 400);
    if (!limiter.allowUpload(ipHash, received, config.uploadBytesPerIpPerHour)) {
      return jsonError("rate_limited", "Upload quota exceeded", 429, { retry_after_seconds: 3600 });
    }

    const bytes = Buffer.concat(chunks);
    const checked = validateSource(job.source_ext, bytes);
    if (!checked.ok) {
      store.updateStatus(job.id, "WAITING_UPLOAD", {
        status: "FAILED",
        error_code: checked.code,
        finished_at: Date.now(),
        expires_at: Date.now() + config.jobRecordTtlSeconds * 1000,
      });
      return jsonError(checked.code, "Source file failed validation", 422);
    }

    await writeSource(config, job.id, job.source_ext, bytes);
    const queued = store.updateStatus(job.id, "WAITING_UPLOAD", {
      status: "QUEUED",
      uploaded_at: Date.now(),
      expires_at: Date.now() + config.jobRecordTtlSeconds * 1000,
    });
    if (!queued) return jsonError("invalid_state", "Job is not waiting for upload", 409);
    void scheduler.tick();
    const updated = store.get(job.id);
    return c.json({ status: "QUEUED", position: updated ? store.position(updated) : 0 });
  });

  app.get("/v1/jobs/:id", (c) => {
    const jobOrError = authorize(store, c.req.param("id"), bearer(c.req.raw));
    if (jobOrError instanceof Response) return jobOrError;
    const job = jobOrError;
    const base = {
      job_id: job.id,
      status: job.status,
      target: job.target,
      created_at: new Date(job.created_at).toISOString(),
    };
    if (job.status === "QUEUED" || job.status === "CONVERTING") {
      return c.json({ ...base, position: store.position(job) });
    }
    if (job.status === "DONE") {
      return c.json({
        ...base,
        output: {
          filename: job.output_name,
          size: job.output_size,
          expires_at: new Date(job.expires_at).toISOString(),
        },
      });
    }
    if (job.status === "FAILED") return c.json({ ...base, error_code: job.error_code });
    return c.json(base);
  });

  app.post("/v1/jobs/:id/download-link", (c) => {
    const jobOrError = authorize(store, c.req.param("id"), bearer(c.req.raw));
    if (jobOrError instanceof Response) return jobOrError;
    const job = jobOrError;
    if (job.status !== "DONE") return jsonError("invalid_state", "Job is not done", 409);
    const dl = randomToken();
    const expires = Date.now() + config.downloadLinkTtlSeconds * 1000;
    store.updateStatus(job.id, "DONE", { dl_token_hash: sha256Hex(dl), dl_expires_at: expires });
    return c.json({
      url: `${config.publicBaseUrl}/v1/jobs/${job.id}/result?dl=${encodeURIComponent(dl)}`,
      expires_at: new Date(expires).toISOString(),
    });
  });

  app.get("/v1/jobs/:id/result", async (c) => {
    const job = store.get(c.req.param("id"));
    const dl = c.req.query("dl") ?? "";
    if (!job || job.status !== "DONE" || !job.output_name) {
      if (job && (job.status === "EXPIRED" || job.status === "CANCELED")) {
        return jsonError("result_gone", "Result is gone", 410);
      }
      return jsonError("link_expired", "Download link is invalid", 403);
    }
    if (!job.dl_token_hash || !job.dl_expires_at || job.dl_expires_at < Date.now() || !safeEqualHex(job.dl_token_hash, sha256Hex(dl))) {
      return jsonError("link_expired", "Download link is invalid or expired", 403);
    }
    const path = join(config.dataDir, "out", job.id, job.output_name);
    let size = 0;
    try {
      size = (await stat(path)).size;
    } catch {
      return jsonError("result_gone", "Result is gone", 410);
    }
    const headers = new Headers({
      "content-type": mimeFor(job.target),
      "content-disposition": contentDisposition(job.output_name),
      "accept-ranges": "bytes",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
    const range = c.req.header("range");
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) return new Response(null, { status: 416, headers });
      const start = Number(match[1]);
      const end = match[2] ? Number(match[2]) : size - 1;
      if (start >= size || end >= size || start > end) return new Response(null, { status: 416, headers });
      headers.set("content-range", `bytes ${start}-${end}/${size}`);
      headers.set("content-length", String(end - start + 1));
      return new Response(createReadStream(path, { start, end }) as unknown as ReadableStream, { status: 206, headers });
    }
    headers.set("content-length", String(size));
    return new Response(createReadStream(path) as unknown as ReadableStream, { status: 200, headers });
  });

  app.delete("/v1/jobs/:id", async (c) => {
    const jobOrError = authorize(store, c.req.param("id"), bearer(c.req.raw));
    if (jobOrError instanceof Response) return jobOrError;
    const job = jobOrError;
    if (job.status === "CANCELED") return c.body(null, 204);
    scheduler.cancel(job.id);
    const from = job.status;
    if (from === "FAILED" || from === "EXPIRED") {
      store.updateStatus(job.id, from, { status: "CANCELED" });
    } else {
      store.updateStatus(job.id, from, {
        status: "CANCELED",
        finished_at: Date.now(),
        expires_at: Date.now() + config.jobRecordTtlSeconds * 1000,
      });
    }
    await rm(join(config.dataDir, "work", job.id), { recursive: true, force: true });
    await rm(join(config.dataDir, "out", job.id), { recursive: true, force: true });
    return c.body(null, 204);
  });

  app.get("/internal/metrics", (c) => {
    return c.text(
      [
        `kt_convert_queue_length ${store.queueLength()}`,
        `kt_convert_converting ${store.convertingCount()}`,
      ].join("\n") + "\n",
      200,
      { "content-type": "text/plain; charset=utf-8" },
    );
  });

  app.notFound(() => jsonError("job_not_found", "Not found", 404));
  return app;
}

export async function measureDisk(dataDir: string): Promise<number> {
  const { readdir } = await import("node:fs/promises");
  async function walk(dir: string): Promise<number> {
    let total = 0;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return 0;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) total += await walk(path);
      else {
        try {
          total += (await stat(path)).size;
        } catch {
          // ignore
        }
      }
    }
    return total;
  }
  await mkdir(dataDir, { recursive: true });
  return walk(dataDir);
}
