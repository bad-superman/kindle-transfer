import { transferError, type ApiError } from "../errors";
import type { HttpClient } from "../ports";
import { parseIsoMs } from "../copy/format";

export interface PairStatus {
  status: string;
  serverTime: number;
  sessionExpiresAt: number | null;
  pendingExpiresAt: number | null;
}

export interface ListedFile {
  id: string;
  filename: string;
  file_size: number;
  status: string;
  createdAt: number | null;
  expiresAt: number | null;
}

export class TransferApi {
  constructor(private readonly http: HttpClient) {}

  async pair(code: string, senderName: string): Promise<PairStatus> {
    const response = await this.http.request<Record<string, unknown>>({
      method: "POST",
      url: "/api/pair",
      json: { code, sender_name: senderName },
      withCredentials: true,
    });
    this.throwIfFailed(response.status, response.json);
    return readPairStatus(response.json);
  }

  async status(): Promise<PairStatus> {
    const response = await this.http.request<Record<string, unknown>>({
      method: "GET",
      url: "/api/pair/status",
      withCredentials: true,
    });
    this.throwIfFailed(response.status, response.json);
    return readPairStatus(response.json);
  }

  async cancelPair(): Promise<void> {
    const response = await this.http.request<Record<string, unknown>>({
      method: "POST",
      url: "/api/pair/cancel",
      json: {},
      withCredentials: true,
    });
    if (response.status === 409) {
      return;
    }
    this.throwIfFailed(response.status, response.json);
  }

  async createFile(filename: string, fileSize: number): Promise<{ fileId: string; uploadUrl: string }> {
    const response = await this.http.request<{ file_id?: string; upload_url?: string; error_code?: string }>({
      method: "POST",
      url: "/api/files",
      json: { filename, file_size: fileSize, mime_type: "application/octet-stream" },
      withCredentials: true,
    });
    this.throwIfFailed(response.status, response.json);
    if (!response.json?.file_id || !response.json.upload_url) {
      throw transferError("unknown", response.status);
    }
    return { fileId: response.json.file_id, uploadUrl: response.json.upload_url };
  }

  async listFiles(): Promise<ListedFile[]> {
    const response = await this.http.request<{ files?: Array<Record<string, unknown>> }>({
      method: "GET",
      url: "/api/files",
      withCredentials: true,
    });
    this.throwIfFailed(response.status, response.json);
    return (response.json?.files ?? []).map((file) => ({
      id: String(file.id ?? ""),
      filename: String(file.filename ?? ""),
      file_size: Number(file.file_size ?? 0),
      status: String(file.status ?? ""),
      createdAt: parseIsoMs(typeof file.created_at === "string" ? file.created_at : null),
      expiresAt: parseIsoMs(typeof file.expires_at === "string" ? file.expires_at : null),
    }));
  }

  async deleteFile(fileId: string): Promise<void> {
    const response = await this.http.request<Record<string, unknown>>({
      method: "DELETE",
      url: `/api/files/${fileId}`,
      withCredentials: true,
    });
    if (response.status === 404) {
      return;
    }
    this.throwIfFailed(response.status, response.json);
  }

  async closeSession(): Promise<void> {
    const response = await this.http.request<Record<string, unknown>>({
      method: "POST",
      url: "/api/session/close",
      json: {},
      withCredentials: true,
    });
    this.throwIfFailed(response.status, response.json);
  }

  private throwIfFailed(status: number, json: unknown): void {
    if (status >= 200 && status < 300) {
      return;
    }
    throw readError(status, json);
  }
}

function readPairStatus(json: Record<string, unknown> | null): PairStatus {
  const serverTime = parseIsoMs(typeof json?.server_time === "string" ? json.server_time : null) ?? Date.now();
  return {
    status: String(json?.status ?? "NONE"),
    serverTime,
    sessionExpiresAt: parseIsoMs(typeof json?.session_expires_at === "string" ? json.session_expires_at : null),
    pendingExpiresAt: parseIsoMs(typeof json?.pending_expires_at === "string" ? json.pending_expires_at : null),
  };
}

function readError(status: number, json: unknown): ApiError {
  if (status === 0) {
    return transferError("network", 0);
  }
  const payload = json && typeof json === "object" ? (json as { error_code?: string }) : null;
  return transferError(payload?.error_code || "unknown", status);
}
