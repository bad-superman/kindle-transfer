import type { StoredObject, TransferProvider } from "./transfer-provider";

export class CloudTransferProvider implements TransferProvider {
  constructor(private readonly bucket: R2Bucket) {}

  async put(objectKey: string, body: ReadableStream | ArrayBuffer | null, size: number): Promise<void> {
    if (!body) {
      throw new Error("Upload body is required");
    }
    await this.bucket.put(objectKey, body, {
      httpMetadata: { contentType: "application/octet-stream" },
      customMetadata: { size: String(size) },
    });
  }

  async get(objectKey: string): Promise<StoredObject | null> {
    const object = await this.bucket.get(objectKey);
    if (!object) {
      return null;
    }
    return { body: object.body, size: object.size };
  }

  async delete(objectKey: string): Promise<void> {
    await this.bucket.delete(objectKey);
  }
}
