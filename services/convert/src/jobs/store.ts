import type { SqlDatabase } from "../db.js";

export type JobStatus =
  | "WAITING_UPLOAD"
  | "QUEUED"
  | "CONVERTING"
  | "DONE"
  | "FAILED"
  | "CANCELED"
  | "EXPIRED";

export interface JobRow {
  id: string;
  token_hash: string;
  ip_hash: string;
  status: JobStatus;
  source_name: string | null;
  source_ext: string;
  source_size: number;
  target: string;
  output_name: string | null;
  output_size: number | null;
  error_code: string | null;
  attempts: number;
  created_at: number;
  uploaded_at: number | null;
  started_at: number | null;
  finished_at: number | null;
  expires_at: number;
  dl_token_hash: string | null;
  dl_expires_at: number | null;
}

export function migrate(db: SqlDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL,
      ip_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      source_name TEXT,
      source_ext TEXT NOT NULL,
      source_size INTEGER NOT NULL,
      target TEXT NOT NULL,
      output_name TEXT,
      output_size INTEGER,
      error_code TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      uploaded_at INTEGER,
      started_at INTEGER,
      finished_at INTEGER,
      expires_at INTEGER NOT NULL,
      dl_token_hash TEXT,
      dl_expires_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS jobs_queue ON jobs(status, uploaded_at);
    CREATE INDEX IF NOT EXISTS jobs_expiry ON jobs(expires_at);
    CREATE INDEX IF NOT EXISTS jobs_ip ON jobs(ip_hash, created_at);
  `);
}

export class JobStore {
  constructor(private readonly db: SqlDatabase) {}

  insert(job: JobRow): void {
    this.db
      .prepare(
        `INSERT INTO jobs (
          id, token_hash, ip_hash, status, source_name, source_ext, source_size, target,
          output_name, output_size, error_code, attempts, created_at, uploaded_at, started_at,
          finished_at, expires_at, dl_token_hash, dl_expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        job.id,
        job.token_hash,
        job.ip_hash,
        job.status,
        job.source_name,
        job.source_ext,
        job.source_size,
        job.target,
        job.output_name,
        job.output_size,
        job.error_code,
        job.attempts,
        job.created_at,
        job.uploaded_at,
        job.started_at,
        job.finished_at,
        job.expires_at,
        job.dl_token_hash,
        job.dl_expires_at,
      );
  }

  get(id: string): JobRow | null {
    return (this.db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as JobRow | undefined) ?? null;
  }

  updateStatus(id: string, from: JobStatus, patch: Partial<JobRow>): boolean {
    const current = this.get(id);
    if (!current || current.status !== from) return false;
    const next = { ...current, ...patch };
    const result = this.db
      .prepare(
        `UPDATE jobs SET status = ?, source_name = ?, output_name = ?, output_size = ?, error_code = ?,
         attempts = ?, uploaded_at = ?, started_at = ?, finished_at = ?, expires_at = ?,
         dl_token_hash = ?, dl_expires_at = ?
         WHERE id = ? AND status = ?`,
      )
      .run(
        next.status,
        next.source_name,
        next.output_name,
        next.output_size,
        next.error_code,
        next.attempts,
        next.uploaded_at,
        next.started_at,
        next.finished_at,
        next.expires_at,
        next.dl_token_hash,
        next.dl_expires_at,
        id,
        from,
      );
    return result.changes === 1;
  }

  countCreatedSince(ipHash: string, since: number): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS count FROM jobs WHERE ip_hash = ? AND created_at > ?")
      .get(ipHash, since) as { count: number };
    return Number(row.count);
  }

  countActive(ipHash: string): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS count FROM jobs
         WHERE ip_hash = ? AND status IN ('WAITING_UPLOAD', 'QUEUED', 'CONVERTING')`,
      )
      .get(ipHash) as { count: number };
    return Number(row.count);
  }

  queueLength(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS count FROM jobs WHERE status IN ('QUEUED', 'CONVERTING')")
      .get() as { count: number };
    return Number(row.count);
  }

  convertingCount(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM jobs WHERE status = 'CONVERTING'").get() as {
      count: number;
    };
    return Number(row.count);
  }

  nextQueued(): JobRow | null {
    return (
      (this.db
        .prepare("SELECT * FROM jobs WHERE status = 'QUEUED' ORDER BY uploaded_at ASC LIMIT 1")
        .get() as JobRow | undefined) ?? null
    );
  }

  position(job: JobRow): number {
    if (job.status !== "QUEUED" && job.status !== "CONVERTING") return 0;
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS count FROM jobs
         WHERE status IN ('QUEUED', 'CONVERTING')
           AND (uploaded_at < ? OR (uploaded_at = ? AND id < ?))`,
      )
      .get(job.uploaded_at ?? 0, job.uploaded_at ?? 0, job.id) as { count: number };
    return Number(row.count);
  }

  listByStatus(status: JobStatus): JobRow[] {
    return this.db.prepare("SELECT * FROM jobs WHERE status = ?").all(status) as unknown as JobRow[];
  }

  listExpired(now: number): JobRow[] {
    return this.db.prepare("SELECT * FROM jobs WHERE expires_at <= ?").all(now) as unknown as JobRow[];
  }

  listOlderThan(before: number): JobRow[] {
    return this.db
      .prepare("SELECT * FROM jobs WHERE created_at <= ? AND status IN ('FAILED', 'CANCELED', 'EXPIRED')")
      .all(before) as unknown as JobRow[];
  }

  delete(id: string): void {
    this.db.prepare("DELETE FROM jobs WHERE id = ?").run(id);
  }
}
