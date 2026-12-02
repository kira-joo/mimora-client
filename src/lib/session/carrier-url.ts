/*
 * A carrier's tracking URL never reaches the browser. For an API carrier it can be the carrier's JSON endpoint (Egypt
 * Post's points at its `GetShipmentDetails` API), which is no page a customer can open, and for any carrier the
 * storefront follows a parcel itself — there is no "track on the carrier's site" link. The backend keeps the URL; this
 * is the client's boundary and drops it: `trackingUrl` anywhere, and `url` on an order's `tracking` block.
 */
export function withoutCarrierUrls<T>(value: T): T {
  return scrub(value, false) as T;
}

function scrub(value: unknown, insideTracking: boolean): unknown {
  if (Array.isArray(value)) return value.map((item) => scrub(item, false));
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === "trackingUrl" || (insideTracking && key === "url")) continue;
    out[key] = scrub(child, key === "tracking");
  }
  return out;
}
