const RECEIVER_CSP =
  "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'";
const SENDER_CSP =
  "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'";

export function applySecurityHeaders(response: Response, kind: "receiver" | "sender" | "api"): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  if (kind === "receiver") {
    headers.set("Content-Security-Policy", RECEIVER_CSP);
  } else if (kind === "sender") {
    headers.set("Content-Security-Policy", SENDER_CSP);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
