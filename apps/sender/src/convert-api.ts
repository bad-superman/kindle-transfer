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

  upload(jobId: string, token: string, file: Blob, onProgress?: (pct: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", `${this.base}/jobs/${jobId}/source`);
      xhr.setRequestHeader("authorization", `Bearer ${token}`);
      xhr.setRequestHeader("content-type", "application/octet-stream");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve();
          return;
        }
        let code = "internal";
        try {
          code = String((JSON.parse(xhr.responseText) as { error_code?: string }).error_code ?? "internal");
        } catch {
          code = "internal";
        }
        reject(Object.assign(new Error("upload_failed"), { code }));
      };
      xhr.onerror = () => reject(Object.assign(new Error("upload_failed"), { code: "network" }));
      xhr.send(file);
    });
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

  async cancel(jobId: string, token: string): Promise<void> {
    const response = await fetch(`${this.base}/jobs/${jobId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}` },
    });
    if (!response.ok && response.status !== 204) {
      const body = await readJson(response);
      throw Object.assign(new Error("cancel_failed"), { code: body?.error_code ?? "internal" });
    }
  }

  private async get<T>(path: string): Promise<T> {
    const response = await fetch(`${this.base}${path}`);
    const body = await readJson(response);
    if (!response.ok) throw Object.assign(new Error("request_failed"), { code: body?.error_code ?? "internal" });
    return body as T;
  }
}
