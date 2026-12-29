export function isSameOriginMutation(request: Request): boolean {
  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get("Origin");
  // Chrome sends Origin: null on form POST when Referrer-Policy is no-referrer.
  if (origin && origin !== "null") {
    return origin === requestOrigin;
  }
  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      return new URL(referer).origin === requestOrigin;
    } catch {
      return false;
    }
  }
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if (fetchSite) {
    return fetchSite === "same-origin" || fetchSite === "none";
  }
  // Older Kindle browsers may omit Origin, Referer, and Fetch Metadata.
  return true;
}
