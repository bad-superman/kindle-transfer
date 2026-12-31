export interface HttpClient {
  request<T>(req: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    url: string;
    headers?: Record<string, string>;
    json?: unknown;
    withCredentials?: boolean;
    timeoutMs?: number;
  }): Promise<{ status: number; headers: Record<string, string>; json: T | null }>;
}

export interface PickedFile {
  name: string;
  size: number;
  handle: unknown;
}

export interface FilePicker {
  pick(opts: { multiple: boolean; extensions: string[] }): Promise<PickedFile[]>;
}

export interface Uploader {
  upload(opts: {
    url: string;
    method: "PUT" | "POST";
    file: PickedFile;
    headers?: Record<string, string>;
    withCredentials?: boolean;
    onProgress(sent: number, total: number): void;
  }): { done: Promise<{ status: number; json: unknown }>; abort(): void };
}

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface FileSaver {
  save(opts: { url: string; filename: string }): Promise<"started" | "unsupported">;
}

export interface PlatformInfo {
  kind: "h5" | "weapp" | "xhs";
  inWeChatBrowser: boolean;
  defaultSenderName(): string;
  onVisibilityChange(cb: (visible: boolean) => void): () => void;
  isOnline(): boolean;
}

export interface Ports {
  http: HttpClient;
  picker: FilePicker;
  uploader: Uploader;
  kv: KeyValueStore;
  saver: FileSaver;
  platform: PlatformInfo;
  now(): number;
}
