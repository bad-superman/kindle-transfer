export class RateLimiter {
  private readonly requests = new Map<string, number[]>();
  private readonly uploadBytes = new Map<string, { at: number; bytes: number }[]>();

  allowRequest(ipHash: string, limit: number, now = Date.now()): boolean {
    const windowStart = now - 60_000;
    const stamps = (this.requests.get(ipHash) ?? []).filter((at) => at > windowStart);
    if (stamps.length >= limit) {
      this.requests.set(ipHash, stamps);
      return false;
    }
    stamps.push(now);
    this.requests.set(ipHash, stamps);
    return true;
  }

  allowUpload(ipHash: string, bytes: number, limit: number, now = Date.now()): boolean {
    const windowStart = now - 3_600_000;
    const entries = (this.uploadBytes.get(ipHash) ?? []).filter((entry) => entry.at > windowStart);
    const used = entries.reduce((sum, entry) => sum + entry.bytes, 0);
    if (used + bytes > limit) {
      this.uploadBytes.set(ipHash, entries);
      return false;
    }
    entries.push({ at: now, bytes });
    this.uploadBytes.set(ipHash, entries);
    return true;
  }
}
