import type { HttpClient } from "@core/ports";

export const http: HttpClient = {
  async request(req) {
    const controller = new AbortController();
    const timeout = req.timeoutMs ?? 15000;
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(req.url, {
        method: req.method,
        headers: {
          ...(req.json !== undefined ? { "Content-Type": "application/json" } : {}),
          ...req.headers,
        },
        body: req.json !== undefined ? JSON.stringify(req.json) : undefined,
        credentials: req.withCredentials ? "same-origin" : "omit",
        signal: controller.signal,
      });
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });
      const text = await response.text();
      let json = null;
      if (text) {
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
      }
      return { status: response.status, headers, json };
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      return { status: 0, headers: {}, json: { error_code: aborted ? "timeout" : "network" } };
    } finally {
      clearTimeout(timer);
    }
  },
};
