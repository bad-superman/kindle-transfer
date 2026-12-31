import type { PickedFile } from "../ports";
import type { Connection } from "./connection";

export type { Connection };

export interface BookItem {
  localId: string;
  fileId?: string;
  name: string;
  size: number;
  ext: string;
  state: "queued" | "uploading" | "ready" | "failed" | "stale";
  progress: number;
  error?: string;
  canRetry: boolean;
  oldKindleCannotDownload: boolean;
  saving?: boolean;
}

export interface TransferState {
  connection: Connection;
  senderName: string;
  clockOffsetMs: number;
  items: BookItem[];
  notice: string | null;
}

export interface HeldFile {
  localId: string;
  file: PickedFile;
  attempts: number;
}
