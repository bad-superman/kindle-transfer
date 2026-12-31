export interface ConvertHealth {
  ok: boolean;
  accepting: boolean;
  queue_length: number;
}

export interface CreatedJob {
  job_id: string;
  job_token: string;
}

export interface JobStatus {
  status: string;
  position?: number;
  error_code?: string;
  output?: { filename: string; size: number };
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export class ConvertApi {
  constructor(private readonly base: string) {}

  health(): Promise<ConvertHealth> {
    return this.get("/health");
  }

  async createJob(filename: string, size: number, target: string): Promise<CreatedJob> {
    const response = await fetch(`${this.base}/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename, size, target }),
    });
    const body = await readJson(response);
    if (!response.ok) throw Object.assign(new Error("create_failed"), { code: body?.error_code ?? "internal" });
    return body as unknown as CreatedJob;
  }

  async upload(jobId: string, token: string, file: Blob): Promise<void> {
    const response = await fetch(`${this.base}/jobs/${jobId}/source`, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/octet-stream",
      },
      body: file,
    });
    const body = await readJson(response);
    if (!response.ok) throw Object.assign(new Error("upload_failed"), { code: body?.error_code ?? "internal" });
  }

  async status(jobId: string, token: string): Promise<JobStatus> {
    const response = await fetch(`${this.base}/jobs/${jobId}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const body = await readJson(response);
    if (!response.ok) throw Object.assign(new Error("status_failed"), { code: body?.error_code ?? "internal" });
    return body as unknown as JobStatus;
  }

  async downloadLink(jobId: string, token: string): Promise<{ url: string }> {
    const response = await fetch(`${this.base}/jobs/${jobId}/download-link`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    const body = await readJson(response);
    if (!response.ok) throw Object.assign(new Error("download_failed"), { code: body?.error_code ?? "internal" });
    return body as unknown as { url: string };
  }

  private async get<T>(path: string): Promise<T> {
    const response = await fetch(`${this.base}${path}`);
    const body = await readJson(response);
    if (!response.ok) throw Object.assign(new Error("request_failed"), { code: body?.error_code ?? "internal" });
    return body as T;
  }
}
