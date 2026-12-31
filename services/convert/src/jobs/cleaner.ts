import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { ConvertConfig } from "../config.js";
import type { JobStore } from "./store.js";

export class Cleaner {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly config: ConvertConfig,
    private readonly store: JobStore,
  ) {}

  start(): void {
    this.timer = setInterval(() => {
      void this.sweep();
    }, 60_000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep(): Promise<void> {
    const now = Date.now();
    for (const job of this.store.listExpired(now)) {
      if (job.status === "WAITING_UPLOAD") {
        this.store.updateStatus(job.id, "WAITING_UPLOAD", {
          status: "EXPIRED",
          expires_at: now + this.config.jobRecordTtlSeconds * 1000,
        });
        await rm(join(this.config.dataDir, "work", job.id), { recursive: true, force: true });
      } else if (job.status === "DONE") {
        this.store.updateStatus(job.id, "DONE", {
          status: "EXPIRED",
          expires_at: now + this.config.jobRecordTtlSeconds * 1000,
        });
        await rm(join(this.config.dataDir, "out", job.id), { recursive: true, force: true });
      }
    }
    const cutoff = now - this.config.jobRecordTtlSeconds * 1000;
    for (const job of this.store.listOlderThan(cutoff)) {
      this.store.delete(job.id);
    }
  }
}
