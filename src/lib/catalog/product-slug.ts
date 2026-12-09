/**
 * The slug exactly as the catalog stores it. A dynamic route segment can reach a
 * page percent-encoded (an Arabic slug), and everything downstream — the slug-list
 * lookup, the request path (which the endpoint layer encodes itself) and the
 * per-product cache tag (a hash of the real characters) — needs the decoded form.
 * Decoding a plain slug is a no-op; a malformed escape is returned as is.
 */
export function catalogSlug(routeSlug: string): string {
  try {
    return decodeURIComponent(routeSlug);
  } catch {
    return routeSlug;
  }
}
