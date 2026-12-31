import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db.js";
import { createApp, measureDisk } from "../src/http/app.js";
import { RateLimiter } from "../src/http/ratelimit.js";
import { Cleaner } from "../src/jobs/cleaner.js";
import { Scheduler } from "../src/jobs/scheduler.js";
import { JobStore, migrate } from "../src/jobs/store.js";
import { drmEpub, minimalEpub } from "./helpers.js";

const dirs: string[] = [];

async function setup(overrides: Record<string, string> = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), "kt-convert-"));
  dirs.push(dataDir);
  const config = loadConfig({
    KT_CONVERT_TEST: "1",
    DATA_DIR: dataDir,
    PUBLIC_BASE_URL: "http://127.0.0.1:8788",
    ALLOWED_ORIGINS: "https://kindle.amz-tools.xyz",
    ...overrides,
  });
  const { db } = openDatabase(join(dataDir, "jobs.db"));
  migrate(db);
  const store = new JobStore(db);
  const scheduler = new Scheduler(config, store);
  const cleaner = new Cleaner(config, store);
  const app = createApp({
    config,
    store,
    scheduler,
    cleaner,
    limiter: new RateLimiter(),
    diskBytes: () => measureDisk(dataDir),
  });
  return { app, store, scheduler, config, db };
}

afterEach(async () => {
  while (dirs.length) {
    const dir = dirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

async function waitFor(app: ReturnType<typeof createApp>, id: string, token: string, status: string) {
  for (let i = 0; i < 40; i += 1) {
    const response = await app.request(`/v1/jobs/${id}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const body = await response.json();
    if (body.status === status) return body;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`job did not reach ${status}`);
}

describe("kt-convert api", () => {
  it("reports health and capabilities", async () => {
    const { app } = await setup();
    const health = await app.request("/v1/health");
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true, accepting: true, version: "1.0.0" });
    const caps = await app.request("/v1/capabilities");
    expect(caps.headers.get("cache-control")).toBe("public, max-age=300");
    expect(await caps.json()).toMatchObject({
      inputs: ["epub", "mobi", "azw3", "azw", "fb2", "docx", "txt"],
      targets: ["mobi", "azw3", "epub"],
      max_source_bytes: 52428800,
    });
  });

  it("converts a small epub with the mock converter and downloads it", async () => {
    const { app, scheduler } = await setup();
    const epub = minimalEpub();
    const created = await app.request("/v1/jobs", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.8" },
      body: JSON.stringify({ filename: "三体.epub", size: epub.length, target: "mobi" }),
    });
    expect(created.status).toBe(201);
    const job = await created.json();
    expect(job.job_token).toBeTruthy();

    const uploaded = await app.request(`/v1/jobs/${job.job_id}/source`, {
      method: "PUT",
      headers: { authorization: `Bearer ${job.job_token}`, "content-type": "application/octet-stream" },
      body: epub,
    });
    expect(uploaded.status).toBe(200);
    await scheduler.tick();
    const done = await waitFor(app, job.job_id, job.job_token, "DONE");
    expect(done.output.filename).toBe("三体.mobi");

    const link = await app.request(`/v1/jobs/${job.job_id}/download-link`, {
      method: "POST",
      headers: { authorization: `Bearer ${job.job_token}` },
    });
    const download = await link.json();
    const url = new URL(download.url);
    const result = await app.request(`${url.pathname}${url.search}`);
    expect(result.status).toBe(200);
    expect(result.headers.get("content-type")).toBe("application/x-mobipocket-ebook");
    expect(result.headers.get("content-disposition")).toContain("filename*=UTF-8''");
    expect(await result.text()).toContain("MOCK-mobi-MOBI6");
    const ranged = await app.request(`${url.pathname}${url.search}`, { headers: { range: "bytes=0-3" } });
    expect(ranged.status).toBe(206);
    expect(await ranged.text()).toBe("MOCK");

    const again = await app.request(`/v1/jobs/${job.job_id}/download-link`, {
      method: "POST",
      headers: { authorization: `Bearer ${job.job_token}` },
    });
    const second = await again.json();
    const stale = await app.request(`${url.pathname}${url.search}`);
    expect(stale.status).toBe(403);
    const fresh = new URL(second.url);
    expect((await app.request(`${fresh.pathname}${fresh.search}`)).status).toBe(200);
  });

  it("rejects drm epub, bad tokens, and a disallowed origin", async () => {
    const { app } = await setup();
    const epub = drmEpub();
    const created = await app.request("/v1/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename: "locked.epub", size: epub.length, target: "mobi" }),
    });
    const job = await created.json();
    const uploaded = await app.request(`/v1/jobs/${job.job_id}/source`, {
      method: "PUT",
      headers: { authorization: `Bearer ${job.job_token}` },
      body: epub,
    });
    expect(uploaded.status).toBe(422);
    expect(await uploaded.json()).toMatchObject({ error_code: "drm_protected" });

    const missing = await app.request(`/v1/jobs/${job.job_id}`);
    expect(missing.status).toBe(401);

    const origin = await app.request("/v1/health", { headers: { origin: "https://evil.example" } });
    expect(origin.status).toBe(403);
    expect(await origin.json()).toMatchObject({ error_code: "origin_not_allowed" });
  });

  it("rate limits job creation and cancels a waiting job", async () => {
    const { app } = await setup({ JOBS_PER_IP_PER_HOUR: "1", ACTIVE_JOBS_PER_IP: "5" });
    const first = await app.request("/v1/jobs", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.2" },
      body: JSON.stringify({ filename: "a.epub", size: 10, target: "mobi" }),
    });
    expect(first.status).toBe(201);
    const second = await app.request("/v1/jobs", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.2" },
      body: JSON.stringify({ filename: "b.epub", size: 10, target: "mobi" }),
    });
    expect(second.status).toBe(429);

    const job = await first.json();
    const canceled = await app.request(`/v1/jobs/${job.job_id}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${job.job_token}` },
    });
    expect(canceled.status).toBe(204);
    const status = await app.request(`/v1/jobs/${job.job_id}`, {
      headers: { authorization: `Bearer ${job.job_token}` },
    });
    expect((await status.json()).status).toBe("CANCELED");
  });
});
