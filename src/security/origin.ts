export function isSameOriginMutation(request: Request): boolean {
  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get("Origin");
  if (origin) {
    return origin === requestOrigin;
  }
  const referer = request.headers.get("Referer");
  if (!referer) {
    return false;
  }
  try {
    return new URL(referer).origin === requestOrigin;
  } catch {
    return false;
  }
}
