import { COOKIE_MAX_AGE_SECONDS, RECEIVER_COOKIE, SENDER_COOKIE } from "../constants";

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) {
    return null;
  }
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const key = trimmed.slice(0, separator);
    if (key === name) {
      return trimmed.slice(separator + 1);
    }
  }
  return null;
}

export function receiverCookie(token: string, requestUrl: string): string {
  return serializeCookie(RECEIVER_COOKIE, token, requestUrl, "Lax");
}

export function senderCookie(token: string, requestUrl: string): string {
  return serializeCookie(SENDER_COOKIE, token, requestUrl, "Strict");
}

export function clearReceiverCookie(requestUrl: string): string {
  return serializeCookie(RECEIVER_COOKIE, "", requestUrl, "Lax", 0);
}

export function clearSenderCookie(requestUrl: string): string {
  return serializeCookie(SENDER_COOKIE, "", requestUrl, "Strict", 0);
}

function serializeCookie(
  name: string,
  value: string,
  requestUrl: string,
  sameSite: "Lax" | "Strict",
  maxAge = COOKIE_MAX_AGE_SECONDS,
): string {
  const secure = new URL(requestUrl).protocol === "https:";
  const parts = [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    `SameSite=${sameSite}`,
    `Max-Age=${maxAge}`,
  ];
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}
