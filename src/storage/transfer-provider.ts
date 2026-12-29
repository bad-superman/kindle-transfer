export interface StoredObject {
  body: ReadableStream | null;
  size: number;
}

export interface TransferProvider {
  put(objectKey: string, body: ReadableStream | ArrayBuffer | null, size: number): Promise<void>;
  get(objectKey: string): Promise<StoredObject | null>;
  delete(objectKey: string): Promise<void>;
}
