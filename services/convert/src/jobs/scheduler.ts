import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ConvertConfig } from "../config.js";
import { detectTxtEncoding } from "../convert/encoding.js";
import { runConversion } from "../convert/runner.js";
import { outputName } from "../security/filename.js";
import { log } from "../log.js";
import type { JobStore } from "./store.js";

export class Scheduler {
  private running = false;
  private timer: NodeJS.Timeout | null = null;
  private current: { id: string; abort: AbortController } | null = null;

  constructor(
    private readonly config: ConvertConfig,
    private readonly store: JobStore,
  ) {}

  start(): void {
    this.timer = setInterval(() => {
      void this.tick();
    }, 200);
    void this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.current?.abort.abort();
  }

  cancel(id: string): void {
    if (this.current?.id === id) this.current.abort.abort();
  }

  async tick(): Promise<void> {
    if (this.running) return;
    const next = this.store.nextQueued();
    if (!next) return;
    const now = Date.now();
    if (!this.store.updateStatus(next.id, "QUEUED", { status: "CONVERTING", started_at: now })) return;
    this.running = true;
    const abort = new AbortController();
    this.current = { id: next.id, abort };
    const workDir = join(this.config.dataDir, "work", next.id);
    try {
      let inputEncoding: string | undefined;
      if (next.source_ext === "txt") {
        const source = await readFile(join(workDir, `source.${next.source_ext}`));
        inputEncoding = detectTxtEncoding(source);
      }
      const outcome = await runConversion(this.config, {
        jobId: next.id,
        sourceExt: next.source_ext,
        target: next.target,
        inputEncoding,
        workDir,
        signal: abort.signal,
      });
      const latest = this.store.get(next.id);
      if (!latest || latest.status === "CANCELED") {
        await rm(workDir, { recursive: true, force: true });
        return;
      }
      if (!outcome.ok) {
        this.store.updateStatus(next.id, "CONVERTING", {
          status: "FAILED",
          error_code: outcome.code,
          finished_at: Date.now(),
          expires_at: Date.now() + this.config.jobRecordTtlSeconds * 1000,
        });
        await rm(workDir, { recursive: true, force: true });
        log("warn", "convert_failed", { job_id: next.id, error_code: outcome.code });
        return;
      }
      const name = outputName(next.source_name ?? `book.${next.source_ext}`, next.target);
      const outDir = join(this.config.dataDir, "out", next.id);
      await mkdir(outDir, { recursive: true, mode: 0o700 });
      await rename(join(workDir, `out.${next.target}`), join(outDir, name));
      await rm(workDir, { recursive: true, force: true });
      this.store.updateStatus(next.id, "CONVERTING", {
        status: "DONE",
        output_name: name,
        output_size: outcome.size,
        finished_at: Date.now(),
        expires_at: Date.now() + this.config.resultTtlSeconds * 1000,
      });
      log("info", "convert_done", { job_id: next.id, size: outcome.size });
    } catch (error) {
      this.store.updateStatus(next.id, "CONVERTING", {
        status: "FAILED",
        error_code: "internal",
        finished_at: Date.now(),
        expires_at: Date.now() + this.config.jobRecordTtlSeconds * 1000,
      });
      await rm(workDir, { recursive: true, force: true });
      log("error", "convert_error", { job_id: next.id, message: error instanceof Error ? error.message : "error" });
    } finally {
      this.running = false;
      this.current = null;
      void this.tick();
    }
  }
}

export async function recoverJobs(config: ConvertConfig, store: JobStore): Promise<void> {
  for (const job of store.listByStatus("CONVERTING")) {
    if (job.attempts >= 1) {
      store.updateStatus(job.id, "CONVERTING", {
        status: "FAILED",
        error_code: "internal",
        finished_at: Date.now(),
        expires_at: Date.now() + config.jobRecordTtlSeconds * 1000,
      });
    } else {
      store.updateStatus(job.id, "CONVERTING", {
        status: "QUEUED",
        attempts: job.attempts + 1,
        started_at: null,
      });
    }
  }
  for (const job of store.listByStatus("WAITING_UPLOAD")) {
    await rm(join(config.dataDir, "work", job.id), { recursive: true, force: true });
  }
}

export async function writeSource(config: ConvertConfig, jobId: string, ext: string, bytes: Buffer): Promise<void> {
  const dir = join(config.dataDir, "work", jobId);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(join(dir, `source.${ext}`), bytes, { mode: 0o600 });
}
